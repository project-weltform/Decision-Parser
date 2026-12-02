// Ingresso del testo: preprocessore dei commenti, parser generato, normalizzazione.

import { parse as pegParse } from "./grammar.js";
import { parsePhilosophy } from "./parse-philosophy.js";
import type { AstCampo, AstDocumento_Radice, AstElemento, AstItem } from "./ast.js";
import {
  CAMPI_PER_NATURA,
  NATURA_DIMENSIONE,
  type Decisore,
  type Documento,
  type Elemento,
  type GradoSostegno,
  type Interessato,
  type Natura,
  type Ragionamento,
  type NaturaEnunciato,
  type RelazioneFilosofica,
  type TipoCaso,
} from "./model.js";
import { translateParseError, type ParseFailure, type RawPegError } from "./errors.js";

export interface Diagnostic {
  /** codice stabile, utile ai test */
  code: string;
  message: string;
  line?: number;
}

export type ParseResult =
  | { ok: true; ragionamento: Ragionamento; ast: AstDocumento_Radice | null; avvisi: Diagnostic[] }
  | { ok: false; errore: ParseFailure; ast: null };

/**
 * Toglie i commenti «# ... fine riga» rispettando le stringhe.
 * Sostituisce i caratteri con spazi, così le posizioni (riga, colonna)
 * restano quelle del testo originale: gli errori indicano la riga giusta.
 */
export function stripComments(source: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === "#") {
      while (i < source.length && source[i] !== "\n") {
        out += " ";
        i++;
      }
      if (i < source.length) out += "\n";
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    out += ch;
  }
  return out;
}

export function parse(source: string): ParseResult {
  const clean = stripComments(source.replace(/\r\n/g, "\n"));
  if (/^filosofia(?:\s|$)/m.test(clean)) {
    const parsed = parsePhilosophy(source);
    if (!parsed.ok) return { ok: false, errore: parsed.errore, ast: null };
    const ragionamento: Ragionamento = {
      profilo: "filosofia",
      filosofia: parsed.filosofia,
      ambito: parsed.filosofia.scope,
      relazioniFilosofiche: parsed.filosofia.relations.map((r): RelazioneFilosofica => ({
        tipo: r.kind,
        da: r.from,
        a: r.to,
        outcome: r.outcome,
        strength: r.strength,
        line: r.line,
      })),
      titolo: parsed.filosofia.title,
      tipo: null,
      caso: parsed.filosofia.scope,
      decisore: null,
      interessati: [],
      documenti: [],
      elementi: parsed.filosofia.elements.map((e): Elemento => ({
        id: e.id,
        natura: e.kind,
        dimensione: NATURA_DIMENSIONE[e.kind],
        testo: e.text,
        fonte: e.sources[0]?.title ?? null,
        fonteUrl: e.sources[0]?.url ?? null,
        fonti: e.sources.map((s) => ({ titolo: s.title, url: s.url })),
        naturaEnunciato: e.assertionKind as NaturaEnunciato | null,
        stato: e.note,
        sostegno: null,
        scartata: null,
        valuta: [],
        di: null,
        adottata: false,
        cambiato: null,
        allineato: false,
        dipendeDa: [],
        tocca: [],
        obietta: [],
        rispondeA: null,
        replica: null,
        line: e.line,
        campiAnomali: [],
      })),
    };
    return { ok: true, ragionamento, ast: null, avvisi: parsed.avvisi };
  }
  let ast: AstDocumento_Radice;
  try {
    ast = pegParse(clean) as AstDocumento_Radice;
  } catch (e) {
    const raw = e as RawPegError;
    return { ok: false, errore: translateParseError(raw, source), ast: null };
  }
  const { ragionamento, avvisi } = normalize(ast);
  const soloFilosofia: Natura[] = [
    "contesto",
    "fatto",
    "concetto",
    "metodo",
    "tesi",
    "premessa",
    "argomento",
    "obiezione",
    "risposta",
    "caso",
  ];
  const fuoriProfilo = ragionamento.elementi.find((element) => soloFilosofia.includes(element.natura));
  if (fuoriProfilo) {
    const lineText = source.split(/\r\n|\n/)[fuoriProfilo.line - 1] ?? "";
    return {
      ok: false,
      ast: null,
      errore: {
        line: fuoriProfilo.line,
        column: 1,
        offset: source.split(/\r\n|\n/).slice(0, fuoriProfilo.line - 1).join("\n").length,
        lineText,
        message: `Alla riga ${fuoriProfilo.line} «${fuoriProfilo.natura}» richiede il profilo filosofico, che inizia con «filosofia "titolo"».`,
        hint: "Aggiungi l'intestazione filosofia oppure usa una natura del profilo decisionale.",
      },
    };
  }
  return { ok: true, ragionamento, ast, avvisi };
}

function stringsOf(v: unknown): string[] {
  return Array.isArray(v) ? (v as string[]) : [];
}

/**
 * Fonde i campi di un elemento nel modello.
 *
 * I campi scritti sono accettati tutti (il parser è permissivo sui campi: non
 * conosce la natura finché non legge la riga di apertura), ma quelli che non
 * appartengono alla natura non vengono applicati e finiscono in
 * `campiAnomali`: il validatore li denuncia. Meglio un difetto dichiarato che
 * un testo rifiutato con un messaggio criptico.
 */
export function mergeCampi(el: AstElemento): Elemento {
  const out: Elemento = {
    id: el.id,
    natura: el.natura,
    dimensione: NATURA_DIMENSIONE[el.natura],
    testo: null,
    fonte: null,
    fonteUrl: null,
    sostegno: null,
    scartata: null,
    valuta: [],
    di: null,
    adottata: false,
    cambiato: null,
    allineato: false,
    dipendeDa: [],
    tocca: [],
    obietta: [],
    rispondeA: null,
    replica: null,
    naturaEnunciato: null,
    stato: null,
    fonti: [],
    line: el.line,
    campiAnomali: [],
  };
  const ammessi = new Set(CAMPI_PER_NATURA[el.natura]);
  for (const c of el.campi as AstCampo[]) {
    const t = c.t;
    if (t !== "dice" && !ammessi.has(t)) {
      if (!out.campiAnomali.includes(t)) out.campiAnomali.push(t);
      continue;
    }
    switch (t) {
      case "dice":
        out.testo = String(c.v);
        break;
      case "fonte":
        out.fonte = String(c.v);
        out.fonteUrl = c.url ?? null;
        break;
      case "sostegno":
        out.sostegno = c.v as GradoSostegno;
        break;
      case "scartata":
        out.scartata = String(c.v);
        break;
      case "valuta":
        out.valuta = out.valuta.concat(stringsOf(c.v));
        break;
      case "di":
        out.di = String(c.v);
        break;
      case "adottata":
        out.adottata = true;
        break;
      case "cambiato":
        out.cambiato = String(c.v);
        break;
      case "allineato":
        out.allineato = true;
        break;
      case "dipendeDa":
        out.dipendeDa = out.dipendeDa.concat(stringsOf(c.v));
        break;
      case "tocca":
        out.tocca = out.tocca.concat(stringsOf(c.v));
        break;
      case "obietta":
        out.obietta = out.obietta.concat(stringsOf(c.v));
        break;
      case "rispondeA":
        out.rispondeA = String(c.v);
        break;
      case "replica":
        out.replica = String(c.v);
        break;
    }
  }
  return out;
}

/** Normalizza l'albero riga-per-riga nel modello per dimensioni. */
export function normalize(ast: AstDocumento_Radice): {
  ragionamento: Ragionamento;
  avvisi: Diagnostic[];
} {
  const rag: Ragionamento = {
    titolo: null,
    tipo: null,
    caso: null,
    decisore: null,
    interessati: [],
    documenti: [],
    elementi: [],
  };
  const avvisi: Diagnostic[] = [];
  const firstLine: Record<string, number> = {};

  const claim = (what: string, line: number) => {
    if (firstLine[what] !== undefined) {
      avvisi.push({
        code: `duplicato_${what}`,
        message: `La riga ${line} ripete «${what}», già dichiarato alla riga ${firstLine[what]}: vale il primo.`,
        line,
      });
      return false;
    }
    firstLine[what] = line;
    return true;
  };

  for (const item of ast.items as AstItem[]) {
    switch (item.kind) {
      case "ragionamento":
        if (claim("ragionamento", item.line)) rag.titolo = item.titolo;
        break;
      case "tipo":
        if (claim("tipo", item.line)) rag.tipo = item.tipo as TipoCaso;
        break;
      case "caso":
        if (claim("caso", item.line)) rag.caso = item.caso;
        break;
      case "decisore":
        if (claim("decisore", item.line)) rag.decisore = { id: item.id, nome: item.nome } satisfies Decisore;
        break;
      case "interessato":
        rag.interessati.push({ id: item.id, nome: item.nome } satisfies Interessato);
        break;
      case "documento":
        rag.documenti.push({
          id: item.id,
          titolo: item.titolo,
          url: item.url,
        } satisfies Documento);
        break;
      case "elemento":
        rag.elementi.push(mergeCampi(item as AstElemento));
        break;
    }
  }
  return { ragionamento: rag, avvisi };
}

export function naturaDi(id: string, rag: Ragionamento): Natura | null {
  return rag.elementi.find((e) => e.id === id)?.natura ?? null;
}
