// Traduzione degli errori del parser generato (PEG) in messaggi leggibili.
//
// Il parser PEG riporta il primo punto in cui l'analisi non prosegue e l'insieme
// di tutto ciò che si aspettava lì. Quel lessico ("Expected X, Y, Z but "w"
// found") non dice nulla a chi scrive un ragionamento: alla riga 3 di un
// elemento elenca anche tutte le righe di primo livello possibili.
//
// Qui si legge il TESTO della riga in cui è caduto l'errore, si riconosce in
// che blocco si trova, e si dice una cosa sola: che che cosa manca o che cosa
// non esiste lì. Non è un sistema di recupero dagli errori: si segnala il
// primo punto di rottura e si smette.

import { NATURE, type Natura } from "./model.js";

export interface ParseFailure {
  /** riga 1-based */
  line: number;
  /** colonna 1-based */
  column: number;
  /** offset di carattere, 0-based */
  offset: number;
  /** messaggio in italiano, pronto da mostrare */
  message: string;
  /** la riga di testo su cui è caduto l'errore */
  lineText: string;
  /** proposta di correzione, quando è deducibile */
  hint?: string;
}

export interface RawPegError {
  message: string;
  location?: {
    start: { offset: number; line: number; column: number };
    end?: { offset: number; line: number; column: number };
  };
}

type Block = "elemento" | "ragionamento" | "caso" | "decisore" | "interessato" | "documento" | "nessuno";

const CAMPI: Record<Block, string[]> = {
  elemento: [
    "dice",
    "fonte",
    "dipende da",
    "sostegno",
    "valuta",
    "scartata",
    "di",
    "adottata",
    "cambiato",
    "allineato",
    "tocca",
    "obietta",
    "risponde a",
    "replica",
  ],
  ragionamento: [],
  caso: [],
  decisore: [],
  interessato: [],
  documento: [],
  nessuno: [],
};

const PRIMO_LIVELLO = [
  "ragionamento \"titolo\"",
  "tipo politica, regolatoria, clinica, tecnica, etica, aziendale, esempio",
  "caso \"descrizione\"",
  "decisore nome: \"chi decide\"",
  "interessato nome: \"chi è toccato\"",
  "documento nome: \"titolo\" @ indirizzo",
  "elemento nome :: natura",
];

const NATURA_ELENCO = NATURE.join(", ");

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = cur;
  }
  return prev[n];
}

function nearest(word: string, candidates: string[]): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (const c of candidates) {
    const d = levenshtein(word, c);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return bestD <= 2 && best ? best : null;
}

/** Il blocco che contiene una certa riga, guardando all'indietro la prima riga a colonna 1. */
function blockAt(lines: string[], lineNo: number): Block {
  for (let i = lineNo - 1; i >= 0; i--) {
    const l = lines[i];
    if (l === undefined) continue;
    const t = l.trim();
    if (!t || t.startsWith("#")) continue;
    if (/^[ \t]/.test(l)) continue;
    const head = /^([a-z]+)/.exec(t)?.[1] as Block | undefined;
    if (!head) return "nessuno";
    return head in CAMPI ? (head as Block) : "nessuno";
  }
  return "nessuno";
}

function unquote(raw: string): string {
  const m = /^"(.*)"$/s.exec(raw);
  return m ? m[1] : raw;
}

function humanizeExpected(found: string[]): string {
  const labels = new Set<string>();
  for (const raw of found) {
    const key = unquote(raw);
    if (!key || key.startsWith("!")) continue;
    labels.add(key === "\n" || key === "\r\n" ? "un ritorno a capo" : `«${key}»`);
  }
  const list = [...labels];
  if (list.length === 0) return "un elemento del linguaggio";
  if (list.length === 1) return list[0];
  return list.slice(0, 3).join(", oppure ");
}

function splitExpected(blob: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  let inQ = false;
  for (let i = 0; i < blob.length; i++) {
    const ch = blob[i];
    if (ch === '"' && blob[i - 1] !== "\\") inQ = !inQ;
    if (!inQ && (ch === "[" || ch === "(")) depth++;
    if (!inQ && (ch === "]" || ch === ")")) depth--;
    if (!inQ && depth === 0 && ch === "," && blob[i + 1] === " ") {
      parts.push(cur);
      cur = "";
      i++;
      continue;
    }
    cur += ch;
  }
  if (cur) parts.push(cur);
  return parts;
}

/** Conta le virgolette non protette: se dispari, una stringa resta aperta. */
function oddQuotes(text: string): boolean {
  let count = 0;
  let escaped = false;
  for (const ch of text) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === '"') count++;
  }
  return count % 2 === 1;
}

export function translateParseError(err: RawPegError, source: string): ParseFailure {
  const loc = err.location?.start ?? { offset: 0, line: 1, column: 1 };
  const lines = source.split(/\r\n|\n/);
  const lineText = lines[loc.line - 1] ?? "";
  const trimmed = lineText.trim();

  const base = { line: loc.line, column: loc.column, offset: loc.offset, lineText };

  // 1. stringa aperta: virgolette dispari sulla riga
  if (oddQuotes(lineText)) {
    return {
      ...base,
      message: `Alla riga ${loc.line} una virgoletta è aperta e non chiusa: il testo tra virgolette finisce a fine riga.`,
      hint: 'Chiudi la stringa con «"» sulla stessa riga.',
    };
  }

  // 2. riga indentata: siamo dentro i campi di un blocco
  const indented = /^[ \t]+\S/.test(lineText);
  const block = blockAt(lines, loc.line);
  if (indented) {
    const first = /^[ \t]+([a-z_][a-z0-9_]*)(?:\s+(da|di))?\s*(.*)$/.exec(lineText);
    const word = first?.[1] ?? "";
    const secondo = first?.[2] ?? "";
    const nomeCampo = secondo ? `${word} ${secondo}` : word;
    const campi = CAMPI[block] ?? [];
    if ((word === "dipend" || (word === "dipende" && secondo !== "da")) && campi.includes("dipende da")) {
      return {
        ...base,
        message:
          word === "dipend"
            ? `Alla riga ${loc.line} «dipend» non è un campo: la dipendenza si dichiara con «dipende da», seguito dal nome dell'elemento da cui si dipende.`
            : `Alla riga ${loc.line} «dipende» è aperto ma manca «da»: la forma è «dipende da <nome>».`,
        hint: "Per esempio: dipende da s1, o1",
      };
    }
    if (nomeCampo && campi.length && !campi.includes(nomeCampo)) {
      const sugg = nearest(nomeCampo, campi) ?? nearest(word, campi.map((c) => c.split(" ")[0]));
      return {
        ...base,
        message: `Alla riga ${loc.line} il campo «${nomeCampo}» non esiste in un elemento. I campi di un elemento sono: ${campi.join(", ")}.`,
        ...(sugg ? { hint: `Forse intendevi «${sugg}»?` } : {}),
      };
    }
    // campo noto ma contenuto non valido
    if (nomeCampo && campi.includes(nomeCampo)) {
      const rest = (first?.[3] ?? "").trim();
      const aiuto = campoAiuto[nomeCampo] ?? campoAiuto[word];
      if (!rest) {
        return {
          ...base,
          message: `Alla riga ${loc.line} il campo «${nomeCampo}» è aperto ma vuoto: subito dopo serve il suo contenuto.`,
          ...(aiuto ? { hint: aiuto } : {}),
        };
      }
      return {
        ...base,
        message: `Alla riga ${loc.line} il contenuto del campo «${nomeCampo}» non è nel formato previsto. ${aiuto ?? ""}`.trim(),
      };
    }
  }

  // 3. riga di primo livello che comincia con una parola sconosciuta
  if (!indented && trimmed) {
    const head = /^([A-Za-zàèéìòù_][A-Za-z0-9àèéìòù_]*)/.exec(trimmed)?.[1] ?? "";
    if (head && !PRIMO_LIVELLO.some((k) => k.startsWith(head))) {
      const known = PRIMO_LIVELLO.map((k) => k.split(" ")[0]).filter((k) => k === k.toLowerCase());
      const sugg = nearest(head.toLowerCase(), known);
      return {
        ...base,
        message: `Alla riga ${loc.line} il testo comincia con «${head}», che non è un elemento del linguaggio. Le righe possibili sono: ${PRIMO_LIVELLO.join("; ")}.`,
        ...(sugg ? { hint: `Forse intendevi «${sugg}»?` } : {}),
      };
    }
    // elemento senza ::
    if (/^elemento\b/.test(trimmed) && !trimmed.includes("::")) {
      const after = trimmed.replace(/^elemento\s+/, "");
      const natura = after.split(/\s+/).find((w) => (NATURE as string[]).includes(w));
      return {
        ...base,
        message: `Alla riga ${loc.line} manca il segno «::» tra il nome dell'elemento e la sua natura.`,
        hint:
          "La forma è: elemento nome :: natura. Per esempio: elemento e1 :: entita" +
          (natura ? ` — qui la natura sembra essere «${natura}».` : ""),
      };
    }
    // elemento con :: ma natura assente o inventata
    const pm = /^elemento\s+([a-z][a-z0-9_]*)\s*::\s*([A-Za-zàèéìòù_]*)\s*$/.exec(trimmed);
    if (pm) {
      const word = pm[2];
      if (!word) {
        return {
          ...base,
          message: `Alla riga ${loc.line} l'elemento ${pm[1]} non dichiara la sua natura.`,
          hint: `Le nature ammesse sono: ${NATURA_ELENCO}.`,
        };
      }
      if (!(NATURE as string[]).includes(word)) {
        const sugg = nearest(word.toLowerCase(), NATURE as unknown as string[]);
        return {
          ...base,
          message: `Alla riga ${loc.line} la natura «${word}» non esiste. Ogni elemento deve dichiarare la sua natura tra: ${NATURA_ELENCO}.`,
          ...(sugg ? { hint: `Forse intendevi «${sugg}»?` } : {}),
        };
      }
    }
  }

  // 4. fallback: solo l'attesa, senza l'elenco grezzo
  const m = /^Expected (.*?) but (.*) found\.?$/s.exec(err.message ?? "");
  if (/but end of input found/.test(err.message ?? "")) {
    return {
      ...base,
      message: `Alla riga ${loc.line} il testo finisce prima del previsto: manca ancora qualcosa in questa riga.`,
    };
  }
  if (m) {
    const expected = humanizeExpected(splitExpected(m[1]));
    const foundRaw = unquote(m[2]);
    const found = foundRaw === "end of input" ? "" : foundRaw;
    return {
      ...base,
      message:
        found === ""
          ? `Alla riga ${loc.line} manca ${expected}.`
          : `Alla riga ${loc.line}, colonna ${loc.column}, qui serve ${expected}, ma c'è «${found}».`,
    };
  }
  return {
    ...base,
    message: `Alla riga ${loc.line} il testo non può continuare qui.`,
  };
}

const campoAiuto: Record<string, string> = {
  dice: 'La forma è: dice "il testo dell\'elemento".',
  fonte: 'La forma è: fonte "riferimento" oppure fonte "riferimento" @ https://indirizzo.',
  "dipende da": "La forma è: dipende da nome1, nome2 (nomi di altri elementi).",
  sostegno: "La forma è: sostegno stimata, oppure plausibile, oppure speculativa.",
  valuta: "La forma è: valuta nome1, nome2 (nomi di obiettivi dichiarati in Problem).",
  scartata: 'La forma è: scartata "perché l\'alternativa è stata esclusa".',
  di: "La forma è: di nome (l'alternativa da cui questa conseguenza discende).",
  adottata: "«adottata» non ha contenuto: è la marca dell'alternativa scelta.",
  cambiato: 'La forma è: cambiato "che cosa è cambiato in questo elemento".',
  allineato: "«allineato» non ha contenuto: è la marca di un elemento riletto dopo un cambiamento a monte.",
  tocca: "La forma è: tocca nome1, nome2 (nomi di interessati dichiarati).",
  obietta: "La forma è: obietta nome1, nome2 (nomi degli elementi a cui si obietta).",
  "risponde a": "La forma è: risponde a nome (il nome dell'elemento che obietta, a cui questa replica risponde).",
  replica: 'La forma è: replica "la risposta all\'obiezione".',
};

export function isNatura(word: string): word is Natura {
  return (NATURE as string[]).includes(word);
}
