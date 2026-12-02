// Il corpus dei ragionamenti codificati, come dati e non come elenco di casi.
//
// Perché un modulo separato: la pagina `/corpus` non deve essere una seconda
// vista dei singoli casi, deve essere il livello d'insieme. Tutto ciò che si
// può contare viene da qui, e viene dal validatore vero — `validate()` sui
// ragionamenti letti dal disco, non da numeri scritti a mano e non da un
// elenco di codici duplicato: i codici sono `ALL_*_CODES`.
//
// La parte che si può provare senza toccare il disco è `costruisciCorpus`: le
// prende una lista di esiti di parsing e rende i conteggi. `leggiCorpus` è
// l'unica funzione che legge i file, e resta un guscio sottile intorno a
// `lib/catalog.ts`, così la pagina e l'endpoint JSON vedono gli stessi numeri
// che vede il catalogo.
//
// Nessun punteggio, nessuna graduatoria: i numeri sono conteggi per leggere il
// corpus, non giudizi sui casi. È la stessa regola del report del validatore.

import {
  ALL_DEFECT_CODES,
  ALL_FALLACY_CODES,
  ALL_GAP_CODES,
  ALL_STALE_CODES,
  ALL_SUSPECT_CODES,
  DIMENSIONI,
  TIPI_CASO,
  analyzePhilosophy,
  findingTitle,
  validate,
  type Dimensione,
  type Finding,
  type FindingCode,
  type FindingKind,
  type PhilosophyElementKind,
  type PhilosophyFinding,
  type PhilosophyRelationKind,
  type PhilosophyRelationOutcome,
  type PhilosophyRelationStrength,
  type ParseResult,
  type Ragionamento,
  type Report,
  type TipoCaso,
} from "@ragio/core";
import type { CatalogError } from "./catalog";
import type { Objection } from "./store";

// ---------- le famiglie e i codici ----------

/** Le cinque famiglie nell'ordine in cui il validatore le produce. */
export const FAMIGLIE: FindingKind[] = ["lacuna", "fallacia", "difetto", "sospetto", "stantio"];

export const FAMIGLIA_LABEL: Record<FindingKind, string> = {
  lacuna: "lacuna",
  fallacia: "fallacia",
  difetto: "difetto",
  sospetto: "sospetto",
  stantio: "stantio",
};

/**
 * Tutti i codici che il validatore può produrre, presi dalle liste vere e non
 * riscritti qui. L'ordine è quello delle famiglie sopra.
 */
export function tuttiICodici(): FindingCode[] {
  return [
    ...ALL_GAP_CODES,
    ...ALL_FALLACY_CODES,
    ...ALL_DEFECT_CODES,
    ...ALL_SUSPECT_CODES,
    ...ALL_STALE_CODES,
  ];
}

/** La famiglia di un codice, cercata nell'elenco vero invece che indovinata dal prefisso. */
export function famigliaDi(code: FindingCode): FindingKind {
  if ((ALL_GAP_CODES as readonly string[]).includes(code)) return "lacuna";
  if ((ALL_FALLACY_CODES as readonly string[]).includes(code)) return "fallacia";
  if ((ALL_DEFECT_CODES as readonly string[]).includes(code)) return "difetto";
  if ((ALL_SUSPECT_CODES as readonly string[]).includes(code)) return "sospetto";
  return "stantio";
}

// ---------- le forme ----------

/** Un reperto, con il contesto che serve a leggerlo dentro il corpus. */
export interface RepertoCorpus {
  code: FindingCode;
  kind: FindingKind;
  titolo: string;
  dettaglio: string;
  casoId: string;
  /** il titolo del caso, se il caso ne ha uno */
  casoTitolo: string | null;
  /** l'elemento colpito; null per i reperti che riguardano il ragionamento */
  elemento: string | null;
  dimensione: Dimensione | null;
  riga: number | null;
  /** l'interessato colpito, quando il reperto riguarda una persona e non un elemento */
  interessato: string | null;
}

/** Un elemento del corpus, ridotto a ciò che serve leggerlo come dato. */
export interface ElementoCorpus {
  casoId: string;
  id: string;
  natura: string;
  dimensione: Dimensione;
  riga: number;
  testo: string | null;
  fonte: string | null;
  sostegno: string | null;
  valuta: string[];
  scartata: string | null;
  adottata: boolean;
  cambiato: string | null;
  allineato: boolean;
  dipendeDa: string[];
  tocca: string[];
  /** quanti reperti colpiscono questo elemento */
  reperti: number;
}

/** Una riga dell'elenco dei ragionamenti codificati. */
export interface CasoCorpus {
  id: string;
  file: string;
  titolo: string | null;
  /** il tipo dichiarato del caso (v2); null se manca o è illeggibile */
  tipo: TipoCaso | null;
  caso: string | null;
  decisore: string | null;
  /** le date trovate nel testo del caso, in ordine; null se non ce ne sono */
  anni: number[] | null;
  elementi: number;
  perDimensione: Record<Dimensione, number>;
  perFamiglia: Record<FindingKind, number>;
  reperti: number;
  stantii: number;
  /** elementi di natura «obiettivo»: i criteri dichiarati */
  obiettivi: number;
  /** elementi di natura «alternativa»: le strade nominate */
  alternative: number;
  obiezioni: number;
  errore: CatalogError | null;
}

/** Il conteggio di un codice su tutto il corpus, con la sua ripartizione per caso. */
export interface ConteggioCodice {
  code: FindingCode;
  kind: FindingKind;
  titolo: string;
  totale: number;
  perCaso: Record<string, number>;
}

/** Un'obiezione umana, con il contesto del caso in cui è stata scritta. */
export interface ObiezioneCorpus extends Objection {
  casoTitolo: string | null;
}

export interface CasoFilosoficoCorpus {
  id: string;
  file: string;
  titolo: string | null;
  elementi: number;
  relazioni: number;
  perTipoElemento: Record<string, number>;
  perTipoRelazione: Record<string, number>;
  perEsito: Record<string, number>;
  perForza: Record<string, number>;
  rilievi: PhilosophyFinding[];
}

export interface CorpusFilosofico {
  casi: CasoFilosoficoCorpus[];
  illeggibili: Array<{ id: string; file: string; errore: CatalogError }>;
  elementi: number;
  relazioni: number;
  rilieviStrutturali: number;
  promemoria: number;
  perTipoElemento: Record<string, number>;
  perTipoRelazione: Record<string, number>;
  perEsito: Record<string, number>;
  perForza: Record<string, number>;
}

export interface Corpus {
  /** solo i casi leggibili, in ordine di file */
  casi: CasoCorpus[];
  /** i file che non si leggono o non parsano: elencati, fuori da ogni conteggio */
  illeggibili: CasoCorpus[];
  /** tutti gli elementi di tutti i casi leggibili */
  elementi: ElementoCorpus[];
  reperti: RepertoCorpus[];
  /** un conteggio per ogni codice del validatore, anche quelli mai comparsi */
  perCodice: ConteggioCodice[];
  perFamiglia: Record<FindingKind, number>;
  /** quanti casi per ciascun tipo: i conteggi si leggono per tipo, non solo in totale */
  perTipo: Record<string, number>;
  /** codici che il corpus non produce: la loro esistenza lo si vede, la loro assenza anche */
  codiciAssenti: FindingCode[];
  /** quanti elementi ha il corpus (somma dei casi leggibili) */
  totaleElementi: number;
  stantii: number;
  obiettivi: number;
  alternative: number;
  obiezioni: ObiezioneCorpus[];
  /** gli obiettivi che nessuna alternativa valuta, con il caso */
  obiettiviNonValutati: Array<{ casoId: string; obiettivo: string; riga: number | null }>;
  /** statistiche del profilo filosofico, non sommate ai reperti decisionali */
  filosofia: CorpusFilosofico;
}

// ---------- la data del caso, ricavata dal testo ----------

/**
 * Le date di una decisione non sono un campo del linguaggio: quando ci sono
 * stanno nella prosa del caso, oppure nei titoli dei documenti citati. Qui le
 * si leggono dal testo — quattro cifre che si possono leggere come un anno — e
 * la pagina dichiara che sono ricavate così. Se non se ne trova nessuna, il
 * periodo resta null: meglio un vuoto dichiarato di una data inventata.
 */
export function anniDelCaso(rag: Ragionamento): number[] | null {
  const testi = [rag.caso ?? "", rag.titolo ?? "", ...rag.documenti.map((d) => d.titolo)];
  const anni = new Set<number>();
  for (const t of testi) {
    for (const m of t.matchAll(/\b(1[5-9]\d{2}|20\d{2})\b/g)) {
      anni.add(Number(m[1]));
    }
  }
  if (anni.size === 0) return null;
  return [...anni].sort((a, b) => a - b);
}

/** «1963» quando l'anno è uno, «1960–1963» quando è un periodo. */
export function periodo(anni: number[] | null): string | null {
  if (!anni || anni.length === 0) return null;
  if (anni.length === 1) return String(anni[0]);
  return `${anni[0]}–${anni[anni.length - 1]}`;
}

// ---------- costruzione, senza disco ----------

/**
 * Un caso già letto, oppure l'errore che ne ha impedito la lettura. Due forme
 * e non una perché un file illeggibile non ha un `ParseResult`: il catalogo lo
 * descrive già con `CatalogError`, e il corpus non deve inventarsi una
 * posizione nel testo che nessuno ha letto.
 */
export type CasoGrezzo =
  | { id: string; file: string; esito: ParseResult }
  | { id: string; file: string; errore: CatalogError };

const TIPI_ELEMENTO_FILOSOFICO: PhilosophyElementKind[] = [
  "contesto",
  "fatto",
  "scenario",
  "concetto",
  "metodo",
  "assunzione",
  "tesi",
  "premessa",
  "argomento",
  "obiezione",
  "risposta",
  "conseguenza",
  "caso",
];

const TIPI_RELAZIONE_FILOSOFICA: PhilosophyRelationKind[] = [
  "definisce",
  "presuppone",
  "premessa_di",
  "sostiene",
  "contesta",
  "risponde_a",
  "affronta",
  "illustra",
  "mette_alla_prova",
  "collocata_in",
  "produce",
  "variante_di",
];

const ESITI_RELAZIONE_FILOSOFICA: PhilosophyRelationOutcome[] = [
  "aperta",
  "attenuata",
  "superata",
  "non_valutata",
];

const FORZE_RELAZIONE_FILOSOFICA: PhilosophyRelationStrength[] = [
  "forte",
  "debole",
  "contestata",
];

function conteggiVuoti(keys: readonly string[], nonDichiarato?: string): Record<string, number> {
  return Object.fromEntries(
    [...keys, ...(nonDichiarato ? [nonDichiarato] : [])].map((key) => [key, 0])
  );
}

function contaValori(
  keys: readonly string[],
  valori: Array<string | null | undefined>,
  nonDichiarato?: string
): Record<string, number> {
  const conteggi = conteggiVuoti(keys, nonDichiarato);
  for (const valore of valori) {
    const key = valore ?? nonDichiarato;
    if (key !== undefined) conteggi[key] = (conteggi[key] ?? 0) + 1;
  }
  return conteggi;
}

function aggregaConteggi(
  casi: CasoFilosoficoCorpus[],
  chiave: "perTipoElemento" | "perTipoRelazione" | "perEsito" | "perForza",
  keys: readonly string[],
  nonDichiarato?: string
): Record<string, number> {
  const conteggi = conteggiVuoti(keys, nonDichiarato);
  for (const caso of casi) {
    for (const [key, count] of Object.entries(caso[chiave])) {
      conteggi[key] = (conteggi[key] ?? 0) + count;
    }
  }
  return conteggi;
}

/** Aggrega i documenti filosofici separatamente dal corpus decisionale. */
export function costruisciCorpusFilosofico(grezzi: CasoGrezzo[]): CorpusFilosofico {
  const casi: CasoFilosoficoCorpus[] = [];
  const illeggibili: CorpusFilosofico["illeggibili"] = [];

  for (const grezzo of grezzi) {
    if ("errore" in grezzo) {
      illeggibili.push({ id: grezzo.id, file: grezzo.file, errore: grezzo.errore });
      continue;
    }
    if (!grezzo.esito.ok) {
      illeggibili.push({
        id: grezzo.id,
        file: grezzo.file,
        errore: {
          line: grezzo.esito.errore.line,
          message: grezzo.esito.errore.message,
          hint: grezzo.esito.errore.hint,
        },
      });
      continue;
    }

    const rag = grezzo.esito.ragionamento;
    if (rag.profilo !== "filosofia") continue;
    const relazioni = rag.relazioniFilosofiche ?? [];
    casi.push({
      id: grezzo.id,
      file: grezzo.file,
      titolo: rag.titolo,
      elementi: rag.elementi.length,
      relazioni: relazioni.length,
      perTipoElemento: contaValori(
        TIPI_ELEMENTO_FILOSOFICO,
        rag.elementi.map((elemento) => elemento.natura)
      ),
      perTipoRelazione: contaValori(
        TIPI_RELAZIONE_FILOSOFICA,
        relazioni.map((relazione) => relazione.tipo)
      ),
      perEsito: contaValori(
        ESITI_RELAZIONE_FILOSOFICA,
        relazioni
          .filter((relazione) => relazione.tipo === "risponde_a" || relazione.tipo === "mette_alla_prova")
          .map((relazione) => relazione.outcome),
        "non_dichiarato"
      ),
      perForza: contaValori(
        FORZE_RELAZIONE_FILOSOFICA,
        relazioni
          .filter((relazione) => relazione.tipo === "sostiene" || relazione.tipo === "contesta")
          .map((relazione) => relazione.strength),
        "non_dichiarata"
      ),
      rilievi: analyzePhilosophy(rag),
    });
  }

  const perTipoElemento = aggregaConteggi(casi, "perTipoElemento", TIPI_ELEMENTO_FILOSOFICO);
  const perTipoRelazione = aggregaConteggi(casi, "perTipoRelazione", TIPI_RELAZIONE_FILOSOFICA);
  const perEsito = aggregaConteggi(
    casi,
    "perEsito",
    ESITI_RELAZIONE_FILOSOFICA,
    "non_dichiarato"
  );
  const perForza = aggregaConteggi(
    casi,
    "perForza",
    FORZE_RELAZIONE_FILOSOFICA,
    "non_dichiarata"
  );
  const rilievi = casi.flatMap((caso) => caso.rilievi);

  return {
    casi,
    illeggibili,
    elementi: casi.reduce((total, caso) => total + caso.elementi, 0),
    relazioni: casi.reduce((total, caso) => total + caso.relazioni, 0),
    rilieviStrutturali: rilievi.filter((finding) => finding.category === "strutturale").length,
    promemoria: rilievi.filter((finding) => finding.category === "promemoria").length,
    perTipoElemento,
    perTipoRelazione,
    perEsito,
    perForza,
  };
}

function vuotoPerDimensione(): Record<Dimensione, number> {
  return { reality: 0, context: 0, scenario: 0, problem: 0, decision: 0 };
}

function vuotoPerFamiglia(): Record<FindingKind, number> {
  return { lacuna: 0, fallacia: 0, difetto: 0, sospetto: 0, stantio: 0 };
}

/** Tutti i reperti di un report come lista sola, senza perdere la famiglia. */
export function repertiDi(report: Report): Finding[] {
  return [
    ...report.lacune,
    ...report.fallacie,
    ...report.difetti,
    ...report.sospetti,
    ...report.stantii,
  ];
}

function repertoCorpus(f: Finding, caso: CasoCorpus): RepertoCorpus {
  const elemento = f.dove.tipo === "elemento" ? f.dove.id : null;
  return {
    code: f.code,
    kind: f.kind,
    titolo: f.titolo,
    dettaglio: f.dettaglio,
    casoId: caso.id,
    casoTitolo: caso.titolo,
    elemento,
    dimensione: f.dove.tipo === "elemento" ? f.dove.dimensione : null,
    riga: f.dove.tipo === "elemento" ? f.dove.line : null,
    interessato: f.dove.tipo === "interessato" ? f.dove.id : null,
  };
}

function casoInErrore(id: string, file: string, errore: CatalogError): CasoCorpus {
  return {
    id,
    file,
    titolo: null,
    tipo: null,
    caso: null,
    decisore: null,
    anni: null,
    elementi: 0,
    perDimensione: vuotoPerDimensione(),
    perFamiglia: vuotoPerFamiglia(),
    reperti: 0,
    stantii: 0,
    obiettivi: 0,
    alternative: 0,
    obiezioni: 0,
    errore,
  };
}

/**
 * Costruisce il corpus da casi già letti. È pura: non tocca il disco, quindi
 * i test possono darle un testo rotto e vedere che non entra nei conteggi.
 *
 * Le obiezioni si passano già lette: chi chiama sa se il registro era vuoto o
 * illeggibile, e la pagina deve poterlo dire.
 */
export function costruisciCorpus(
  grezzi: CasoGrezzo[],
  obiezioni: Objection[] = [],
  filosoficiGrezzi: CasoGrezzo[] = []
): Corpus {
  const casi: CasoCorpus[] = [];
  const illeggibili: CasoCorpus[] = [];
  const reperti: RepertoCorpus[] = [];
  const perCodiceMappa = new Map<FindingCode, ConteggioCodice>();
  for (const code of tuttiICodici()) {
    perCodiceMappa.set(code, {
      code,
      kind: famigliaDi(code),
      titolo: findingTitle(code),
      totale: 0,
      perCaso: {},
    });
  }
  const obiettiviNonValutati: Array<{ casoId: string; obiettivo: string; riga: number | null }> = [];
  const elementi: ElementoCorpus[] = [];

  for (const g of grezzi) {
    if ("errore" in g) {
      illeggibili.push(casoInErrore(g.id, g.file, g.errore));
      continue;
    }
    if (!g.esito.ok) {
      illeggibili.push(
        casoInErrore(g.id, g.file, {
          line: g.esito.errore.line,
          message: g.esito.errore.message,
          hint: g.esito.errore.hint,
        })
      );
      continue;
    }
    const rag = g.esito.ragionamento;
    if (rag.profilo === "filosofia") continue;
    const report = validate(rag);

    const perDimensione = vuotoPerDimensione();
    for (const e of rag.elementi) perDimensione[e.dimensione] += 1;

    const caso: CasoCorpus = {
      id: g.id,
      file: g.file,
      titolo: rag.titolo,
      tipo: rag.tipo,
      caso: rag.caso,
      decisore: rag.decisore ? rag.decisore.nome : null,
      anni: anniDelCaso(rag),
      elementi: rag.elementi.length,
      perDimensione,
      perFamiglia: vuotoPerFamiglia(),
      reperti: 0,
      stantii: report.stantii.length,
      obiettivi: rag.elementi.filter((e) => e.natura === "obiettivo").length,
      alternative: rag.elementi.filter((e) => e.natura === "alternativa").length,
      obiezioni: 0,
      errore: null,
    };

    for (const f of repertiDi(report)) {
      caso.perFamiglia[f.kind] += 1;
      caso.reperti += 1;
      reperti.push(repertoCorpus(f, caso));
      const c = perCodiceMappa.get(f.code);
      if (c) {
        c.totale += 1;
        c.perCaso[caso.id] = (c.perCaso[caso.id] ?? 0) + 1;
      }
    }

    for (const e of rag.elementi) {
      elementi.push({
        casoId: caso.id,
        id: e.id,
        natura: e.natura,
        dimensione: e.dimensione,
        riga: e.line,
        testo: e.testo,
        fonte: e.fonte,
        sostegno: e.sostegno,
        valuta: e.valuta,
        scartata: e.scartata,
        adottata: e.adottata,
        cambiato: e.cambiato,
        allineato: e.allineato,
        dipendeDa: e.dipendeDa,
        tocca: e.tocca,
        reperti: 0,
      });
    }

    for (const f of report.lacune) {
      if (f.code !== "manca_obiettivo_valutato") continue;
      obiettiviNonValutati.push({
        casoId: caso.id,
        obiettivo: f.dove.tipo === "elemento" ? f.dove.id : "—",
        riga: f.dove.tipo === "elemento" ? f.dove.line : null,
      });
    }

    casi.push(caso);
  }

  const perCodice = [...perCodiceMappa.values()];

  const perFamiglia = vuotoPerFamiglia();
  for (const c of casi) {
    for (const k of FAMIGLIE) perFamiglia[k] += c.perFamiglia[k];
  }

  const obiezioniCorpus: ObiezioneCorpus[] = obiezioni.map((o) => ({
    ...o,
    casoTitolo: casi.find((c) => c.id === o.caseId)?.titolo ?? null,
  }));
  for (const c of casi) {
    c.obiezioni = obiezioniCorpus.filter((o) => o.caseId === c.id).length;
  }

  // quanti reperti colpiscono ciascun elemento
  const perElemento = new Map<string, number>();
  for (const r of reperti) {
    if (!r.elemento) continue;
    const k = `${r.casoId}::${r.elemento}`;
    perElemento.set(k, (perElemento.get(k) ?? 0) + 1);
  }
  for (const e of elementi) {
    e.reperti = perElemento.get(`${e.casoId}::${e.id}`) ?? 0;
  }

  // i casi per tipo: la tassonomia è chiusa, quindi ogni valore compare con
  // zero anche se nessun caso lo usa. Un tipo assente è un fatto sul corpus.
  const perTipo: Record<string, number> = {};
  for (const t of TIPI_CASO) perTipo[t] = 0;
  for (const c of casi) {
    const t = c.tipo ?? "senza tipo";
    perTipo[t] = (perTipo[t] ?? 0) + 1;
  }

  return {
    casi,
    illeggibili,
    elementi,
    reperti,
    perCodice,
    perFamiglia,
    perTipo,
    codiciAssenti: perCodice.filter((c) => c.totale === 0).map((c) => c.code),
    totaleElementi: casi.reduce((n, c) => n + c.elementi, 0),
    stantii: casi.reduce((n, c) => n + c.stantii, 0),
    obiettivi: casi.reduce((n, c) => n + c.obiettivi, 0),
    alternative: casi.reduce((n, c) => n + c.alternative, 0),
    obiezioni: obiezioniCorpus,
    obiettiviNonValutati,
    filosofia: costruisciCorpusFilosofico(filosoficiGrezzi),
  };
}

/** L'indirizzo che apre un caso nel tool, eventualmente su un elemento. */
export function linkAlCaso(casoId: string, elemento: string | null): string {
  const base = `/?caso=${encodeURIComponent(casoId)}`;
  return elemento ? `${base}&sel=${encodeURIComponent(elemento)}` : base;
}

/** Le dimensioni che un reperto può colpire, nell'ordine del modello. */
export const DIMENSIONI_REPERTI: Dimensione[] = DIMENSIONI;
