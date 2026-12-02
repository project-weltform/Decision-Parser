// La lettura del corpus dal disco. Un guscio sottile intorno a `lib/catalog.ts`
// e `lib/store.ts`: la pagina e l'endpoint JSON chiamano `leggiCorpus`, e
// ricevono esattamente i numeri che il catalogo e il validatore producono.
//
// Sta in un file separato da `corpus.ts` perché `corpus.ts` è puro — i test gli
// passano gli esiti di parsing e verificano i conteggi senza disco — e perché
// l'import di `node:fs` non deve entrare nel modulo che il test carica.

import { parse, type ParseResult } from "@ragio/core";
import { casesDir, loadCase, readCatalog } from "./catalog";
import { listObjections, type Objection } from "./store";
import { costruisciCorpus, type CasoGrezzo, type Corpus } from "./corpus";

export interface CorpusLetto {
  corpus: Corpus;
  /** il registro delle obiezioni non si è potuto leggere: la pagina lo dice */
  erroreObiezioni: string | null;
  /** dove sono i casi, per dire che il corpus è letto dal disco */
  cartella: string | null;
}

/**
 * Legge entrambi i profili dal catalogo, mantenendoli separati. Un caso che non
 * parsa resta un caso in errore, come nel catalogo, e non contribuisce ai conteggi.
 * Un registro illeggibile non fa cadere la pagina: il corpus si costruisce con
 * le obiezioni note e l'errore viaggia a parte.
 */
export async function leggiCorpus(): Promise<CorpusLetto> {
  const voci = await readCatalog();
  const grezzi: CasoGrezzo[] = [];
  const filosoficiGrezzi: CasoGrezzo[] = [];
  for (const voce of voci) {
    const caricato = await loadCase(voce.id);
    const sorgenteFilosofica =
      caricato?.source.replace(/\r\n/g, "\n").split("\n").some((line) => /^\s*filosofia(?:\s|$)/.test(line)) ??
      false;
    const destinazione =
      voce.profilo === "filosofia" || voce.cartella === "filosofia" || sorgenteFilosofica
        ? filosoficiGrezzi
        : grezzi;
    if (voce.errore) {
      destinazione.push({ id: voce.id, file: voce.file, errore: voce.errore });
      continue;
    }
    if (!caricato) {
      destinazione.push({
        id: voce.id,
        file: voce.file,
        errore: { message: "il file non è leggibile" },
      });
      continue;
    }
    const esito: ParseResult = caricato.parsed;
    destinazione.push({ id: voce.id, file: voce.file, esito });
  }

  let obiezioni: Objection[] = [];
  let erroreObiezioni: string | null = null;
  try {
    obiezioni = await listObjections();
  } catch (e) {
    erroreObiezioni = e instanceof Error ? e.message : "il registro delle obiezioni non è leggibile";
  }

  return {
    corpus: costruisciCorpus(grezzi, obiezioni, filosoficiGrezzi),
    erroreObiezioni,
    cartella: casesDir(),
  };
}

/**
 * Il corpus come dato e basta: nessun messaggio d'errore, nessuna data di
 * lettura. È ciò che l'endpoint `/api/corpus` serve a chi vuole trattarlo con
 * altri strumenti.
 */
export interface CorpusDato {
  generato: string;
  cartella: string | null;
  conteggi: {
    casi: number;
    casiIlleggibili: number;
    elementi: number;
    reperti: number;
    stantii: number;
    obiezioni: number;
    obiettivi: number;
    alternative: number;
  };
  perFamiglia: Corpus["perFamiglia"];
  /** quanti casi per ciascun tipo dichiarato: i conteggi si leggono per tipo */
  perTipo: Corpus["perTipo"];
  perCodice: Corpus["perCodice"];
  codiciAssenti: Corpus["codiciAssenti"];
  casi: Corpus["casi"];
  casiIlleggibili: Corpus["illeggibili"];
  elementi: Corpus["elementi"];
  reperti: Corpus["reperti"];
  obiezioni: Corpus["obiezioni"];
  obiettiviNonValutati: Corpus["obiettiviNonValutati"];
  /** profilo separato: non entra nei conteggi decisionali */
  filosofia: Corpus["filosofia"];
}

export async function corpusComeDato(): Promise<CorpusDato> {
  const letto = await leggiCorpus();
  const c = letto.corpus;
  return {
    generato: new Date().toISOString(),
    cartella: letto.cartella,
    conteggi: {
      casi: c.casi.length,
      casiIlleggibili: c.illeggibili.length,
      elementi: c.totaleElementi,
      reperti: c.reperti.length,
      stantii: c.stantii,
      obiezioni: c.obiezioni.length,
      obiettivi: c.obiettivi,
      alternative: c.alternative,
    },
    perFamiglia: c.perFamiglia,
    perTipo: c.perTipo,
    perCodice: c.perCodice,
    codiciAssenti: c.codiciAssenti,
    casi: c.casi,
    casiIlleggibili: c.illeggibili,
    elementi: c.elementi,
    reperti: c.reperti,
    obiezioni: c.obiezioni,
    obiettiviNonValutati: c.obiettiviNonValutati,
    filosofia: c.filosofia,
  };
}

// `parse` è riesportato per comodità di chi costruisce un corpus da testo, e
// perché questo modulo è il solo punto in cui `@ragio/core` incontra il disco.
export { parse };
