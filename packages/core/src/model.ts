// Modello normalizzato a cinque dimensioni.
//
// L'albero sintattico grezzo (ast.ts) riflette il testo riga per riga.
// Questo modello invece è ciò su cui lavorano il validatore e il frontend:
// gli elementi per dimensione, con i riferimenti ancora da risolvere (la
// risoluzione è compito del validatore, che deve poterli denunciare) e con le
// dipendenze dichiarate dall'autore, così come sono scritte.
//
// Nessuna dipendenza dal parser: un Ragionamento può essere costruito a mano
// (test, import da database) senza passare da testo.

import type {
  PhilosophyDocument,
  PhilosophyRelationOutcome,
  PhilosophyRelationStrength,
} from "./philosophy-model.js";

/** Le cinque dimensioni del modello concettuale. */
export type Dimensione = "reality" | "context" | "scenario" | "problem" | "decision";

/**
 * Il tipo della decisione codificata. È un campo obbligatorio del caso, e la
 * tassonomia è chiusa: senza un tipo, i conteggi d'insieme su un corpus
 * eterogeneo non misurano nulla, perché sommano decisioni che non si possono
 * confrontare. «esempio» non è una scorciatoia: è il tipo di un caso inventato
 * per mostrare il validatore al lavoro, e come tale va dichiarato invece di
 * essere forzato in una categoria reale.
 */
export type TipoCaso =
  | "politica"
  | "regolatoria"
  | "clinica"
  | "tecnica"
  | "etica"
  | "aziendale"
  | "esempio";

export const TIPI_CASO: TipoCaso[] = [
  "politica",
  "regolatoria",
  "clinica",
  "tecnica",
  "etica",
  "aziendale",
  "esempio",
];

export const TIPO_LABEL: Record<TipoCaso, string> = {
  politica: "politica",
  regolatoria: "regolatoria",
  clinica: "clinica",
  tecnica: "tecnica",
  etica: "etica",
  aziendale: "aziendale",
  esempio: "esempio",
};

export const DIMENSIONI: Dimensione[] = ["reality", "context", "scenario", "problem", "decision"];

export const DIMENSIONE_LABEL: Record<Dimensione, string> = {
  reality: "Reality",
  context: "Context",
  scenario: "Scenario",
  problem: "Problem",
  decision: "Decision",
};

/**
 * Il carattere epistemico di ciascuna dimensione. È questa asimmetria — non
 * una preferenza stilistica — che il validatore traduce in controlli:
 * si può chiedere una fonte a una dimensione descrittiva e non a una
 * prescrittiva, e una scelta che si regge solo su descrizioni è una scelta
 * senza criterio.
 */
export const DIMENSIONE_CARATTERE: Record<Dimensione, string> = {
  reality: "descrittiva",
  context: "descrittiva",
  scenario: "modale",
  problem: "normativa",
  decision: "prescrittiva",
};

export const DIMENSIONE_DESCRIZIONE: Record<Dimensione, string> = {
  reality: "il mondo, le entità e le loro relazioni",
  context: "le condizioni attuali e il perimetro di osservazione",
  scenario: "gli eventi, le evoluzioni possibili e le incertezze",
  problem: "la criticità, gli obiettivi e i vincoli",
  decision: "le alternative, i criteri e le conseguenze",
};

/**
 * L'ordine atteso tra le dimensioni. Una dipendenza che va «all'indietro»
 * (per esempio uno Scenario che dipende da una Decision) è sospetta, non
 * impossibile: il validatore la segnala come tale.
 */
export const ORDINE_DIMENSIONE: Record<Dimensione, number> = {
  reality: 0,
  context: 1,
  scenario: 2,
  problem: 3,
  decision: 4,
};

/** Le nature degli elementi. La natura determina la dimensione. */
export type Natura =
  | "entita"
  | "relazione"
  | "assunzione"
  | "condizione"
  | "perimetro"
  | "scenario"
  | "criticita"
  | "obiettivo"
  | "vincolo"
  | "alternativa"
  | "conseguenza"
  | "contesto"
  | "fatto"
  | "concetto"
  | "metodo"
  | "tesi"
  | "premessa"
  | "argomento"
  | "obiezione"
  | "risposta"
  | "caso";

export const NATURE: Natura[] = [
  "entita",
  "relazione",
  "assunzione",
  "condizione",
  "perimetro",
  "scenario",
  "criticita",
  "obiettivo",
  "vincolo",
  "alternativa",
  "conseguenza",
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

export const NATURA_DIMENSIONE: Record<Natura, Dimensione> = {
  entita: "reality",
  relazione: "reality",
  assunzione: "reality",
  condizione: "context",
  perimetro: "context",
  scenario: "scenario",
  criticita: "problem",
  obiettivo: "problem",
  vincolo: "problem",
  alternativa: "decision",
  conseguenza: "decision",
  contesto: "context",
  fatto: "reality",
  concetto: "reality",
  metodo: "reality",
  tesi: "problem",
  premessa: "problem",
  argomento: "problem",
  obiezione: "problem",
  risposta: "problem",
  caso: "scenario",
};

export const NATURA_LABEL: Record<Natura, string> = {
  entita: "entità",
  relazione: "relazione",
  assunzione: "assunzione",
  condizione: "condizione",
  perimetro: "perimetro di osservazione",
  scenario: "scenario",
  criticita: "criticità",
  obiettivo: "obiettivo",
  vincolo: "vincolo",
  alternativa: "alternativa",
  conseguenza: "conseguenza",
  contesto: "contesto",
  fatto: "fatto",
  concetto: "concetto",
  metodo: "metodo",
  tesi: "tesi",
  premessa: "premessa",
  argomento: "argomento",
  obiezione: "obiezione",
  risposta: "risposta",
  caso: "caso",
};

/** Le nature descrittive: affermano come stanno le cose, e vanno documentate. */
export const NATURE_DESCRITTIVE: Natura[] = ["entita", "relazione", "condizione", "perimetro"];

/** Le nature che possono dichiarare un grado di sostegno. */
export const NATURE_MODALI: Natura[] = ["scenario"];

/** Grado di sostegno dichiarato per uno Scenario. Assente = incertezza non dichiarata. */
export type GradoSostegno = "stimata" | "plausibile" | "speculativa";

export type NaturaEnunciato =
  | "descrittiva"
  | "normativa"
  | "definitoria"
  | "metafisica"
  | "epistemica"
  | "valutativa";

export type TipoRelazioneFilosofica =
  | "definisce"
  | "presuppone"
  | "premessa_di"
  | "sostiene"
  | "contesta"
  | "risponde_a"
  | "affronta"
  | "illustra"
  | "mette_alla_prova"
  | "collocata_in"
  | "produce"
  | "variante_di";

export interface RelazioneFilosofica {
  tipo: TipoRelazioneFilosofica;
  da: string;
  a: string;
  outcome?: PhilosophyRelationOutcome | null;
  strength?: PhilosophyRelationStrength | null;
  line: number;
}

export interface FonteElemento {
  titolo: string;
  url: string | null;
}

export const GRADI_SOSTEGNO: GradoSostegno[] = ["stimata", "plausibile", "speculativa"];

export const GRADO_LABEL: Record<GradoSostegno, string> = {
  stimata: "stimata — poggia su un calcolo o su una misura",
  plausibile: "plausibile — è coerente con ciò che si sa, senza calcolo",
  speculativa: "speculativa — è un'ipotesi, non sostenuta da nulla",
};

/** I campi ammessi per ciascuna natura. Fuori da qui, un campo è un difetto. */
export const CAMPI_PER_NATURA: Record<Natura, string[]> = {
  entita: ["fonte", "dipendeDa", "cambiato", "allineato", "tocca", "obietta", "rispondeA", "replica"],
  relazione: ["fonte", "dipendeDa", "cambiato", "allineato", "tocca", "obietta", "rispondeA", "replica"],
  assunzione: ["fonte", "dipendeDa", "cambiato", "allineato", "tocca", "obietta", "rispondeA", "replica"],
  condizione: ["fonte", "dipendeDa", "cambiato", "allineato", "tocca", "obietta", "rispondeA", "replica"],
  perimetro: ["fonte", "dipendeDa", "cambiato", "allineato", "tocca", "obietta", "rispondeA", "replica"],
  scenario: ["sostegno", "fonte", "dipendeDa", "cambiato", "allineato", "tocca", "obietta", "rispondeA", "replica"],
  criticita: ["fonte", "dipendeDa", "cambiato", "allineato", "tocca", "obietta", "rispondeA", "replica"],
  obiettivo: ["fonte", "dipendeDa", "cambiato", "allineato", "tocca", "obietta", "rispondeA", "replica"],
  vincolo: ["fonte", "dipendeDa", "cambiato", "allineato", "tocca", "obietta", "rispondeA", "replica"],
  alternativa: ["fonte", "scartata", "adottata", "valuta", "dipendeDa", "cambiato", "allineato", "tocca", "obietta", "rispondeA", "replica"],
  conseguenza: ["fonte", "di", "dipendeDa", "cambiato", "allineato", "tocca", "obietta", "rispondeA", "replica"],
  contesto: ["fonte"],
  fatto: ["fonte"],
  concetto: ["fonte"],
  metodo: ["fonte"],
  tesi: ["fonte"],
  premessa: ["fonte"],
  argomento: ["fonte"],
  obiezione: ["fonte"],
  risposta: ["fonte"],
  caso: ["fonte"],
};

export const NOME_CAMPO: Record<string, string> = {
  fonte: "fonte",
  dipendeDa: "dipende da",
  tocca: "tocca",
  obietta: "obietta",
  rispondeA: "risponde a",
  replica: "replica",
  sostegno: "sostegno",
  valuta: "valuta",
  scartata: "scartata",
  di: "di",
  adottata: "adottata",
  cambiato: "cambiato",
  allineato: "allineato",
};

export interface Decisore {
  id: string;
  nome: string;
}

export interface Interessato {
  id: string;
  nome: string;
}

export interface Documento {
  id: string;
  titolo: string;
  url: string | null;
}

export interface Elemento {
  id: string;
  natura: Natura;
  dimensione: Dimensione;
  /** null quando l'elemento è dichiarato e vuoto: è già un problema */
  testo: string | null;
  fonte: string | null;
  fonteUrl: string | null;
  /** solo per uno scenario; null = grado non dichiarato */
  sostegno: GradoSostegno | null;
  /** solo per un'alternativa: perché è stata scartata */
  scartata: string | null;
  /** solo per un'alternativa: gli obiettivi su cui è valutata */
  valuta: string[];
  /** solo per una conseguenza: l'alternativa da cui discende */
  di: string | null;
  /** solo per un'alternativa: è quella adottata */
  adottata: boolean;
  /**
   * Se non null, l'autore dichiara che questo elemento è cambiato, e la nota
   * dice che cosa è cambiato. Da qui parte la propagazione: tutto ciò che
   * dipende da lui diventa stantio finché non è riallineato.
   */
  cambiato: string | null;
  /** l'elemento è stato riletto dopo il cambiamento a monte: non è più stantio */
  allineato: boolean;
  /** dipendenze dichiarate dall'autore: il cuore del modello */
  dipendeDa: string[];
  tocca: string[];
  obietta: string[];
  /**
   * A quale obiezione questa replica risponde. È un riferimento, non testo
   * libero, perché solo così il validatore può chiedere conto di una replica
   * che risponde a un elemento diverso dall'obiezione. null = replica non
   * legata a un'obiezione (ed è un'obiezione non affrontata).
   */
  rispondeA: string | null;
  replica: string | null;
  naturaEnunciato?: NaturaEnunciato | null;
  stato?: string | null;
  fonti?: FonteElemento[];
  line: number;
  /** campi scritti nel testo e non ammessi per questa natura */
  campiAnomali: string[];
}

export interface Ragionamento {
  /** assente nei casi storici: decisione è il profilo predefinito */
  profilo?: "filosofia";
  /** modello filosofico completo, inclusi ancore e metadati non condivisi */
  filosofia?: PhilosophyDocument;
  ambito?: string | null;
  relazioniFilosofiche?: RelazioneFilosofica[];
  titolo: string | null;
  /** il tipo della decisione: obbligatorio in v2, null quando manca */
  tipo: TipoCaso | null;
  caso: string | null;
  decisore: Decisore | null;
  interessati: Interessato[];
  documenti: Documento[];
  elementi: Elemento[];
}

// ---------- indici e attraversamenti ----------

export function elementiDi(rag: Ragionamento, dimensione: Dimensione): Elemento[] {
  return rag.elementi.filter((e) => e.dimensione === dimensione);
}

export function elementiDiNatura(rag: Ragionamento, natura: Natura): Elemento[] {
  return rag.elementi.filter((e) => e.natura === natura);
}

export function indice(rag: Ragionamento): Map<string, Elemento> {
  const m = new Map<string, Elemento>();
  for (const e of rag.elementi) if (!m.has(e.id)) m.set(e.id, e);
  return m;
}

/** Per ogni elemento, chi dipende da lui. Il verso che serve alla propagazione. */
export function dipendenzeInverse(rag: Ragionamento): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const e of rag.elementi) {
    for (const d of e.dipendeDa) {
      const arr = m.get(d) ?? [];
      arr.push(e.id);
      m.set(d, arr);
    }
  }
  return m;
}

export interface Stantio {
  id: string;
  dimensione: Dimensione;
  /** il percorso dalla dipendenza modificata a questo elemento */
  via: string[];
  /** quante dipendenze separano l'elemento da quello modificato */
  distanza: number;
}

/**
 * Propagazione: dato l'insieme degli elementi cambiati, restituisce tutti gli
 * elementi a valle che diventano stantii, con il percorso che li collega al
 * cambiamento. Le dipendenze sono dichiarate dall'autore, quindi questa è una
 * conseguenza del testo, non un'inferenza: si propaga esattamente ciò che
 * l'autore ha dichiarato di far dipendere.
 */
export function propagazione(rag: Ragionamento, cambiati: string[]): Stantio[] {
  const inverse = dipendenzeInverse(rag);
  const idx = indice(rag);
  const visto = new Map<string, Stantio>();
  // ricerca in ampiezza: il primo percorso trovato è il più corto
  const coda: Array<{ id: string; via: string[] }> = [];
  for (const c of cambiati) {
    for (const figlio of inverse.get(c) ?? []) {
      coda.push({ id: figlio, via: [c, figlio] });
    }
  }
  while (coda.length) {
    const { id, via } = coda.shift()!;
    if (visto.has(id)) continue;
    const el = idx.get(id);
    if (!el) continue;
    visto.set(id, { id, dimensione: el.dimensione, via, distanza: via.length - 1 });
    for (const figlio of inverse.get(id) ?? []) {
      if (!visto.has(figlio)) coda.push({ id: figlio, via: [...via, figlio] });
    }
  }
  return [...visto.values()].sort((a, b) => a.distanza - b.distanza);
}

/** Chiusura delle dipendenze a monte: gli elementi su cui un elemento poggia, per transitività. */
export function chiudiDipendenze(rag: Ragionamento, partenza: string[]): Elemento[] {
  const idx = indice(rag);
  const visti = new Set<string>();
  const out: Elemento[] = [];
  const pila = [...partenza];
  while (pila.length) {
    const id = pila.pop()!;
    if (visti.has(id)) continue;
    visti.add(id);
    const el = idx.get(id);
    if (!el) continue;
    out.push(el);
    pila.push(...el.dipendeDa);
  }
  return out;
}

export function obiettivi(rag: Ragionamento): Elemento[] {
  return elementiDiNatura(rag, "obiettivo");
}

export function alternative(rag: Ragionamento): Elemento[] {
  return elementiDiNatura(rag, "alternativa");
}

export function adottata(rag: Ragionamento): Elemento | null {
  return rag.elementi.find((e) => e.natura === "alternativa" && e.adottata) ?? null;
}

/** Le obiezioni registrate nel modello: gli elementi che dichiarano «obietta». */
export function obiezioni(rag: Ragionamento): Elemento[] {
  return rag.elementi.filter((e) => e.obietta.length > 0);
}

/**
 * Chi risponde a che cosa, secondo il campo «risponde a»: una mappa
 * obiezione → elementi che dichiarano di replicarvi. È la relazione inversa
 * della dichiarazione dell'autore, e serve al controllo delle obiezioni non
 * affrontate.
 */
export function replicheA(rag: Ragionamento): Map<string, Elemento[]> {
  const m = new Map<string, Elemento[]>();
  for (const e of rag.elementi) {
    if (e.rispondeA === null) continue;
    const arr = m.get(e.rispondeA) ?? [];
    arr.push(e);
    m.set(e.rispondeA, arr);
  }
  return m;
}
