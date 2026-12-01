// Validatore — lavora sul modello normalizzato (model.ts), a cinque dimensioni.
//
// Non dipende dal parser né dalla UI: riceve un Ragionamento e restituisce
// reperti. L'asimmetria delle dimensioni non è decorativa: da essa discendono i
// controlli. Reality e Context sono descrittive e chiedono una fonte; Scenario
// è modale e chiede un grado di sostegno; Problem è normativa e porta gli
// obiettivi, che sono i criteri; Decision è prescrittiva, e una Decision che si
// regge solo su descrizioni è una scelta senza criterio.
//
// VINCOLO DI OBIETTIVO, dichiarato nel codice e non solo nei documenti:
// il validatore non esprime alcun giudizio sulla decisione presa, né un voto
// complessivo. Guarda solo la struttura: che cosa la decisione chiama a
// sostegno, di quale natura sono quegli elementi, che cosa l'autore ha
// lasciato fuori, e che cosa dipende da che cosa. Per questo non esiste, e non
// deve esistere, un campo «punteggio» o «esito» nel report.

import {
  DIMENSIONE_CARATTERE,
  NATURA_LABEL,
  NATURE_DESCRITTIVE,
  ORDINE_DIMENSIONE,
  adottata,
  alternative as tutteAlternative,
  chiudiDipendenze,
  indice,
  obiettivi as tuttiObiettivi,
  propagazione,
  type Dimensione,
  type Elemento,
  type Interessato,
  type Ragionamento,
} from "./model.js";

export type FindingKind = "lacuna" | "fallacia" | "difetto" | "sospetto" | "stantio";

export type GapCode =
  | "manca_dato_empirico"
  | "manca_conseguenza"
  | "manca_alternativa"
  | "manca_interesse"
  | "manca_valore"
  | "manca_sostegno_scenario"
  | "manca_obiettivo_valutato"
  | "manca_valuta"
  | "obiezione_non_affrontata"
  | "fonte_mai_citata";

export type FallacyCode =
  | "prescrittivo_da_descrittivo"
  | "valore_travestito"
  | "circolarita"
  | "assunzione_non_dichiarata";

export type DefectCode =
  | "riferimento_ignoto"
  | "identificatore_duplicato"
  | "elemento_senza_testo"
  | "campo_non_ammesso"
  | "fonte_ignota"
  | "conseguenza_senza_alternativa"
  | "nessun_elemento"
  | "nessuna_decisione"
  | "decisione_ambigua"
  | "tipo_mancante"
  | "replica_fuori_posto"
  | "fonte_non_dichiarata";

export type SuspectCode = "dipendenza_retrograda";

export type StaleCode = "elemento_stantio";

export type FindingCode = GapCode | FallacyCode | DefectCode | SuspectCode | StaleCode;

export type Dove =
  | { tipo: "ragionamento" }
  | { tipo: "elemento"; id: string; dimensione: Dimensione; line: number }
  | { tipo: "interessato"; id: string };

export interface Finding {
  kind: FindingKind;
  code: FindingCode;
  /** etichetta breve, per l'elenco nell'interfaccia */
  titolo: string;
  /** che cosa è stato osservato, in concreto, su questo ragionamento */
  dettaglio: string;
  /** perché è un problema strutturale (spiegazione stabile, da manuale) */
  perche: string;
  dove: Dove;
  /** quanti esseri umani hanno già obiettato su questo punto */
  obiezioniUmane?: number;
}

export interface ValidateOptions {
  /** obiezioni umane già registrate, per collegarle ai reperti */
  obiezioni?: Array<{ code: FindingCode; targetId?: string | null }>;
}

export interface Report {
  lacune: Finding[];
  fallacie: Finding[];
  difetti: Finding[];
  sospetti: Finding[];
  stantii: Finding[];
  /** conteggi per codice: descrittivi, non un voto */
  conteggi: Record<string, number>;
}

// ---------- cataloghi ----------

export const GAP_TITLES: Record<GapCode, string> = {
  manca_dato_empirico: "manca il dato empirico",
  manca_conseguenza: "manca la conseguenza",
  manca_alternativa: "manca l'alternativa",
  manca_interesse: "manca l'interesse coinvolto",
  manca_valore: "manca il criterio che giustifica la scelta",
  manca_sostegno_scenario: "l'incertezza dello scenario non è dichiarata",
  manca_obiettivo_valutato: "un obiettivo che nessuna alternativa valuta",
  manca_valuta: "un'alternativa senza rapporto con i criteri",
  obiezione_non_affrontata: "un'obiezione registrata e non affrontata",
  fonte_mai_citata: "una fonte dichiarata e mai richiamata",
};

export const FALLACY_TITLES: Record<FallacyCode, string> = {
  prescrittivo_da_descrittivo: "decisione prescrittiva che poggia solo su premesse descrittive",
  valore_travestito: "un valore dichiarato come fatto",
  circolarita: "circolarità: l'elemento dipende da ciò da cui dovrebbe dipendere",
  assunzione_non_dichiarata: "assunzione non dichiarata",
};

export const DEFECT_TITLES: Record<DefectCode, string> = {
  riferimento_ignoto: "riferimento a un nome che non esiste",
  identificatore_duplicato: "due elementi con lo stesso nome",
  elemento_senza_testo: "elemento dichiarato ma vuoto",
  campo_non_ammesso: "campo non ammesso per questa natura",
  fonte_ignota: "la fonte citata non è dichiarata tra i documenti",
  conseguenza_senza_alternativa: "una conseguenza che non dice da quale alternativa discende",
  nessun_elemento: "il documento non contiene elementi",
  nessuna_decisione: "manca la dimensione Decision",
  decisione_ambigua: "più alternative risultano adottate",
  tipo_mancante: "il caso non dichiara il proprio tipo",
  replica_fuori_posto: "una replica che non risponde all'obiezione che dovrebbe affrontare",
  fonte_non_dichiarata: "una fonte richiamata e mai dichiarata fra i documenti",
};

export const SUSPECT_TITLES: Record<SuspectCode, string> = {
  dipendenza_retrograda: "dipendenza che va contro l'ordine delle dimensioni",
};

export const STALE_TITLES: Record<StaleCode, string> = {
  elemento_stantio: "elemento stantio: dipende da qualcosa che è cambiato",
};

const GAP_WHY: Record<GapCode, string> = {
  manca_dato_empirico:
    "Un'affermazione sul mondo che non porta con sé la fonte, e che non poggia su nessun altro elemento, non è verificabile da chi legge: chi obietta non sa dove guardare. La lacuna non dice che il dato sia falso, dice che il ragionamento non mette in condizione di controllarlo.",
  manca_conseguenza:
    "Una decisione politica si giustifica mostrando che cosa produrrà e per chi. Un'alternativa senza conseguenze stimate afferma una scelta senza dire che cosa ne seguirà: la parte più contestabile resta implicita.",
  manca_alternativa:
    "Scegliere significa escludere. Se l'alternativa non è nominata, o è nominata senza dire perché è stata scartata, il lettore non può valutare se lo scarto fosse fondato: la decisione appare come l'unica possibile, che è un effetto retorico e non un argomento.",
  manca_interesse:
    "La lacuna tipica di una decisione politica è l'interesse dimenticato: chi subisce la decisione senza essere nominato non ha voce nel ragionamento e non può essere ascoltato.",
  manca_valore:
    "Da una descrizione del mondo non discende da sola una scelta. La dimensione Problem è dove vivono gli obiettivi, cioè i criteri: se è vuota, il criterio che rende preferibile una soluzione è presente ma nascosto, e chi legge non può contestarlo dove sta.",
  manca_sostegno_scenario:
    "Uno scenario è un'affermazione su ciò che potrà accadere. Senza un grado di sostegno dichiarato — stimata, plausibile, speculativa — chi legge non sa quanto la decisione stia scommettendo su di esso, e non può trattarlo con la cautela che merita.",
  manca_obiettivo_valutato:
    "Un obiettivo dichiarato e poi mai richiamato è un criterio che l'autore ha messo per iscritto e di cui non si serve: o è superfluo, o manca il confronto tra le alternative su quel criterio. In entrambi i casi la struttura non dice che cosa l'obiettivo abbia deciso.",
  manca_valuta:
    "Un'alternativa che non dichiara su quali obiettivi si valuta non dice rispetto a che cosa sia preferibile: la scelta tra alternative resta senza termine di paragone dichiarato.",
  obiezione_non_affrontata:
    "Un'obiezione è un dissenso che l'autore stesso ha messo per iscritto. Se resta senza risposta, il documento mostra di conoscere la contestazione e di non rispondervi: chi legge vede una crepa dichiarata e lasciata aperta. Il reperto non dice che la replica sia sbagliata, dice che manca, o che punta altrove. È una lacuna di completezza: manca la parte del ragionamento che doveva chiudere il dissenso.",
  fonte_mai_citata:
    "Una fonte dichiarata in apertura e poi mai richiamata da nessun elemento è un riferimento che promette un appoggio e non lo dà: chi legge crede che il caso poggi su quel documento e non sa dove. Può essere una fonte rimasta da un taglio, o una che il caso avrebbe dovuto usare e non usa. In entrambi i casi la struttura non dice che cosa quella fonte sostenga.",
};

const FALLACY_WHY: Record<FallacyCode, string> = {
  prescrittivo_da_descrittivo:
    "Una Decision dice che cosa si deve fare; Reality e Context dicono soltanto che cosa accade. Se la catena dichiarata dalla decisione non tocca mai un obiettivo o un vincolo di Problem, manca il passaggio che rende la scelta doverosa: è il salto che Hume aveva già nominato, nessun «si deve» si ricava da soli «è». La decisione che ne esce non è giustificata, è soltanto conseguente a una descrizione.",
  valore_travestito:
    "Un giudizio di valore dichiarato come fatto sfugge alla contestazione: sembra un dato, quindi non viene discusso, mentre è esattamente la parte su cui persone diverse legittimamente dissentono. Il reperto segnala il lessico valutativo, non dimostra l'intenzione di chi ha scritto.",
  circolarita:
    "Se un elemento dipende, direttamente o per passaggi intermedi, da ciò che dovrebbe fondare, il ragionamento non aggiunge nulla: conferma la conclusione presupponendola.",
  assunzione_non_dichiarata:
    "Un'assunzione è legittima quando è visibile e contestabile. Quando resta implicita, chi legge non sa su che cosa il ragionamento stia scommettendo.",
};

const DEFECT_WHY: Record<DefectCode, string> = {
  riferimento_ignoto:
    "Un riferimento rotto rompe il grafo delle ragioni: il lettore non può seguire che cosa tocca che cosa.",
  identificatore_duplicato:
    "I nomi sono ciò con cui gli elementi si richiamano: due elementi con lo stesso nome rendono il grafo illeggibile.",
  elemento_senza_testo:
    "Un elemento vuoto occupa un posto nel grafo delle ragioni senza fornire alcuna ragione.",
  campo_non_ammesso:
    "Ogni natura ammette campi diversi: un obiettivo non si scarta, un'alternativa non si enuncia come conseguenza. Un campo scritto fuori posto viene ignorato, e il lettore crede che il ragionamento dica una cosa che non dice.",
  fonte_ignota:
    "Le fonti del caso vanno dichiarate una volta, in apertura, così che chiunque possa ritrovarle e verificarle.",
  conseguenza_senza_alternativa:
    "Una conseguenza appartiene a un'alternativa: senza il campo «di», il lettore non sa se la stima riguarda la strada scelta o quella scartata, e il confronto tra alternative non è ricostruibile.",
  nessun_elemento:
    "La struttura da valutare è fatta di elementi nelle cinque dimensioni: senza elementi non c'è nulla di cui misurare la completezza.",
  nessuna_decisione:
    "Un ragionamento senza alternative e senza conseguenze descrive il mondo e non decide nulla: la dimensione prescrittiva, che è il punto di tutto, è assente.",
  decisione_ambigua:
    "Se più di un'alternativa è segnata come adottata, il testo non dice che cosa sia stato deciso: due scelte incompatibili risultano entrambe vere.",
  tipo_mancante:
    "Il tipo di una decisione non è una formalità: un corpus che somma decisioni tecniche, cliniche e regolatorie senza distinguerle conta un insieme eterogeneo come se fosse omogeneo, e i conteggi d'insieme non misurano più nulla. Il tipo lo dichiara chi scrive, in apertura, scegliendolo dalla tassonomia chiusa del linguaggio.",
  replica_fuori_posto:
    "Una replica è la risposta a un'obiezione: se non dice a quale, o punta a un elemento che non è l'obiezione, il lettore non può sapere quale contestazione sia stata chiusa. Obiezione e replica restano entrambe nel testo, ma il legame fra loro va dichiarato nel campo «risponde a», altrimenti la risposta resta appesa a un punto che non è quello contestato.",
  fonte_non_dichiarata:
    "Un elemento che cita una fonte non dichiarata in apertura rompe il patto della bibliografia: le fonti del caso stanno tutte in un posto solo, così chiunque può ritrovarle e verificarle. Una citazione che compare solo dentro un elemento non è elencata in nessun indice, e chi legge non sa quante e quali fonti il caso usi davvero.",
};

const SUSPECT_WHY: Record<SuspectCode, string> = {
  dipendenza_retrograda:
    "Le dimensioni hanno un ordine: Reality e Context stanno a monte, Scenario stabilisce che cosa può accadere, Problem fissa i criteri, Decision sceglie. Una dipendenza che risale questo ordine — uno Scenario che dipende da una Decision, un obiettivo che dipende da un'alternativa — è sospetta, non impossibile: a volte è legittima, ma va dichiarata sapendo che si sta facendo dipendere il monte dal valle. Per questo il reperto è un sospetto e non un errore.",
};

const STALE_WHY: Record<StaleCode, string> = {
  elemento_stantio:
    "Le dipendenze sono dichiarate dall'autore: se un elemento cambia, tutto ciò che dipende da lui va riletto, perché è stato costruito su una versione che non vale più. Lo stato stantio non dice che l'elemento sia sbagliato; dice che nessuno ha ancora verificato se regga dopo il cambiamento a monte.",
};

/** Lessico valutativo usato per il reperto di valore travestito. */
export const LESSICO_VALUTATIVO: string[] = [
  "doveroso",
  "doverosa",
  "giusto",
  "giusta",
  "ingiusto",
  "ingiusta",
  "migliore",
  "peggiore",
  "auspicabile",
  "inaccettabile",
  "accettabile",
  "indegno",
  "indegna",
  "degno",
  "degna",
  "disumano",
  "inumano",
  "barbarie",
  "civiltà",
  "civile",
  "progresso",
  "arretrato",
  "vergogna",
  "onore",
  "sbagliato",
  "sbagliata",
  "corretto",
  "corretta",
  "ovvio",
  "ovvia",
  "evidente",
  "naturalmente",
  "senza dubbio",
  "innegabile",
];

/** Lessico di ciò che viene dato per scontato senza dichiararlo. */
export const LESSICO_ASSUNTO: string[] = [
  "si presume",
  "si suppone",
  "si assume",
  "presumibilmente",
  "verosimilmente",
  "in genere",
  "di norma",
  "è noto che",
  "come è noto",
  "ovviamente",
  "evidentemente",
  "inevitabilmente",
];

// ---------- utilità ----------

function containsAny(text: string | null, words: string[]): string[] {
  if (!text) return [];
  const t = text.toLowerCase();
  return words.filter((w) => t.includes(w));
}

function etichetta(e: Elemento): string {
  return `${e.id} (${NATURA_LABEL[e.natura]}, ${e.dimensione})`;
}

function isDescrittiva(e: Elemento): boolean {
  return NATURE_DESCRITTIVE.includes(e.natura);
}

/** Una premessa che afferma come stanno le cose: descrittiva o modale. */
function isPremessaDiMondo(e: Elemento): boolean {
  return isDescrittiva(e) || e.natura === "scenario";
}

export function validate(rag: Ragionamento, opts: ValidateOptions = {}): Report {
  if (rag.profilo === "filosofia") {
    return { lacune: [], fallacie: [], difetti: [], sospetti: [], stantii: [], conteggi: {} };
  }

  const lacune: Finding[] = [];
  const fallacie: Finding[] = [];
  const difetti: Finding[] = [];
  const sospetti: Finding[] = [];
  const stantii: Finding[] = [];

  const obiezioni = opts.obiezioni ?? [];
  const countObjections = (code: FindingCode, targetId?: string | null): number =>
    obiezioni.filter(
      (o) =>
        o.code === code &&
        (targetId === undefined || targetId === null || o.targetId === targetId)
    ).length;

  const idx = indice(rag);
  const tutti = rag.elementi;
  const perDove = (e: Elemento): Dove => ({
    tipo: "elemento",
    id: e.id,
    dimensione: e.dimensione,
    line: e.line,
  });

  const alternativaById = new Map(tutteAlternative(rag).map((a) => [a.id, a]));
  const obiettivoById = new Map(tuttiObiettivi(rag).map((o) => [o.id, o]));
  const interessatoById = new Map<string, Interessato>(rag.interessati.map((i) => [i.id, i]));
  const urlDichiarati = new Set(rag.documenti.map((d) => d.url).filter((u): u is string => Boolean(u)));

  // ---------- il tipo del caso ----------
  // Obbligatorio in v2: senza, i conteggi d'insieme sommano decisioni che non
  // si possono confrontare.

  if (rag.tipo === null) {
    difetti.push({
      kind: "difetto",
      code: "tipo_mancante",
      titolo: DEFECT_TITLES.tipo_mancante,
      dettaglio:
        "Il caso non dichiara il proprio tipo: manca la riga «tipo», oppure il valore scritto non è fra quelli ammessi. I valori ammessi sono politica, regolatoria, clinica, tecnica, etica, aziendale, esempio.",
      perche: DEFECT_WHY.tipo_mancante,
      dove: { tipo: "ragionamento" },
    });
  }

  // ---------- attribuzione delle fonti: citata e mai dichiarata ----------
  // Se il caso cita una fonte ma non dichiara alcun «documento», la citazione
  // non è in nessun indice. (Una citazione con indirizzo che non compare fra i
  // documenti dichiarati è già «fonte_ignota»: qui manca l'elenco intero.)
  if (rag.documenti.length === 0) {
    const citanti = rag.elementi.filter((e) => e.fonte !== null || e.fonteUrl !== null);
    if (citanti.length > 0) {
      difetti.push({
        kind: "difetto",
        code: "fonte_non_dichiarata",
        titolo: DEFECT_TITLES.fonte_non_dichiarata,
        dettaglio:
          citanti.length === 1
            ? `Il caso cita una fonte in «${citanti[0].id}» ma non dichiara alcun «documento» in apertura: la fonte non è in nessun indice.`
            : `Il caso cita fonti in ${citanti.length} elementi (${citanti.map((e) => e.id).join(", ")}) ma non dichiara alcun «documento» in apertura: nessuna di quelle fonti è in un indice.`,
        perche: DEFECT_WHY.fonte_non_dichiarata,
        dove: { tipo: "ragionamento" },
      });
    }
  }

  // ---------- difetti di integrità ----------

  const visti = new Set<string>();
  for (const e of tutti) {
    if (visti.has(e.id)) {
      difetti.push({
        kind: "difetto",
        code: "identificatore_duplicato",
        titolo: DEFECT_TITLES.identificatore_duplicato,
        dettaglio: `Il nome «${e.id}» è usato più di una volta (di nuovo alla riga ${e.line}). Vale il primo, ma i riferimenti diventano ambigui.`,
        perche: DEFECT_WHY.identificatore_duplicato,
        dove: perDove(e),
      });
    }
    visti.add(e.id);
  }
  const interessatiVisti = new Set<string>();
  for (const i of rag.interessati) {
    if (interessatiVisti.has(i.id)) {
      difetti.push({
        kind: "difetto",
        code: "identificatore_duplicato",
        titolo: DEFECT_TITLES.identificatore_duplicato,
        dettaglio: `L'interessato «${i.id}» è dichiarato due volte: la seconda volta è ignorata dal registro, ma il nome resta ambiguo.`,
        perche: DEFECT_WHY.identificatore_duplicato,
        dove: { tipo: "interessato", id: i.id },
      });
    }
    interessatiVisti.add(i.id);
  }

  if (tutti.length === 0) {
    difetti.push({
      kind: "difetto",
      code: "nessun_elemento",
      titolo: DEFECT_TITLES.nessun_elemento,
      dettaglio: "Il documento non contiene alcun «elemento»: ci sono un titolo e forse un caso, ma nessuna delle cinque dimensioni è popolata.",
      perche: DEFECT_WHY.nessun_elemento,
      dove: { tipo: "ragionamento" },
    });
  }

  const decisione = tutteAlternative(rag);
  if (tutti.length > 0 && decisione.length === 0) {
    difetti.push({
      kind: "difetto",
      code: "nessuna_decisione",
      titolo: DEFECT_TITLES.nessuna_decisione,
      dettaglio: "Non c'è alcuna «alternativa»: le dimensioni descrittive, modali e normative ci sono, ma la Decision — che cosa si è deciso fra le strade possibili — manca.",
      perche: DEFECT_WHY.nessuna_decisione,
      dove: { tipo: "ragionamento" },
    });
  }
  const adottate = decisione.filter((a) => a.adottata);
  if (adottate.length > 1) {
    difetti.push({
      kind: "difetto",
      code: "decisione_ambigua",
      titolo: DEFECT_TITLES.decisione_ambigua,
      dettaglio: `Sono segnate come «adottata» ${adottate.length} alternative: ${adottate.map((a) => a.id).join(", ")}.`,
      perche: DEFECT_WHY.decisione_ambigua,
      dove: perDove(adottate[1]),
    });
  }

  for (const e of tutti) {
    if (e.testo === null) {
      difetti.push({
        kind: "difetto",
        code: "elemento_senza_testo",
        titolo: DEFECT_TITLES.elemento_senza_testo,
        dettaglio: `L'elemento ${etichetta(e)} è dichiarato ma non dice nulla: manca il campo «dice».`,
        perche: DEFECT_WHY.elemento_senza_testo,
        dove: perDove(e),
      });
    }
    if (e.campiAnomali.length) {
      difetti.push({
        kind: "difetto",
        code: "campo_non_ammesso",
        titolo: DEFECT_TITLES.campo_non_ammesso,
        dettaglio: `L'elemento ${etichetta(e)} usa ${e.campiAnomali.map((c) => `«${c}»`).join(", ")}, che non appartiene a questa natura: il campo è stato ignorato.`,
        perche: DEFECT_WHY.campo_non_ammesso,
        dove: perDove(e),
      });
    }
    if (e.fonteUrl && urlDichiarati.size > 0 && !urlDichiarati.has(e.fonteUrl)) {
      difetti.push({
        kind: "difetto",
        code: "fonte_ignota",
        titolo: DEFECT_TITLES.fonte_ignota,
        dettaglio: `L'elemento ${e.id} cita l'indirizzo ${e.fonteUrl}, che non compare tra i «documento» dichiarati in apertura.`,
        perche: DEFECT_WHY.fonte_ignota,
        dove: perDove(e),
      });
    }

    // replica fuori posto: una replica deve dire a quale obiezione risponde
    if (e.replica !== null) {
      if (e.rispondeA === null) {
        difetti.push({
          kind: "difetto",
          code: "replica_fuori_posto",
          titolo: DEFECT_TITLES.replica_fuori_posto,
          dettaglio: `L'elemento ${e.id} porta una «replica» ma non dichiara il campo «risponde a»: non si sa a quale obiezione risponda.`,
          perche: DEFECT_WHY.replica_fuori_posto,
          dove: perDove(e),
        });
      } else {
        const bersaglio = idx.get(e.rispondeA);
        if (!bersaglio) {
          difetti.push({
            kind: "difetto",
            code: "replica_fuori_posto",
            titolo: DEFECT_TITLES.replica_fuori_posto,
            dettaglio: `L'elemento ${e.id} dice di rispondere a «${e.rispondeA}», che non esiste: la replica resta appesa a un nome che non c'è.`,
            perche: DEFECT_WHY.replica_fuori_posto,
            dove: perDove(e),
          });
        } else if (bersaglio.obietta.length === 0) {
          difetti.push({
            kind: "difetto",
            code: "replica_fuori_posto",
            titolo: DEFECT_TITLES.replica_fuori_posto,
            dettaglio: `L'elemento ${e.id} dice di rispondere a ${etichetta(bersaglio)}, che non è un'obiezione: quell'elemento non dichiara «obietta» verso nessuno.`,
            perche: DEFECT_WHY.replica_fuori_posto,
            dove: perDove(e),
          });
        }
      }
    }

    // tocca -> interessati
    for (const t of e.tocca) {
      if (!interessatoById.has(t)) {
        difetti.push({
          kind: "difetto",
          code: "riferimento_ignoto",
          titolo: DEFECT_TITLES.riferimento_ignoto,
          dettaglio: `L'elemento ${e.id} dice di toccare «${t}», che non è tra gli interessati dichiarati in apertura.`,
          perche: DEFECT_WHY.riferimento_ignoto,
          dove: perDove(e),
        });
      }
    }

    // obietta / valuta / di
    for (const o of e.obietta) {
      if (!idx.has(o)) {
        difetti.push({
          kind: "difetto",
          code: "riferimento_ignoto",
          titolo: DEFECT_TITLES.riferimento_ignoto,
          dettaglio: `L'elemento ${e.id} obietta a «${o}», che non esiste.`,
          perche: DEFECT_WHY.riferimento_ignoto,
          dove: perDove(e),
        });
      }
    }
    for (const v of e.valuta) {
      if (!obiettivoById.has(v)) {
        difetti.push({
          kind: "difetto",
          code: "riferimento_ignoto",
          titolo: DEFECT_TITLES.riferimento_ignoto,
          dettaglio: `L'alternativa ${e.id} dice di valutarsi sull'obiettivo «${v}», che non è un elemento di natura «obiettivo» in Problem.`,
          perche: DEFECT_WHY.riferimento_ignoto,
          dove: perDove(e),
        });
      }
    }
    if (e.natura === "conseguenza") {
      if (e.di === null) {
        difetti.push({
          kind: "difetto",
          code: "conseguenza_senza_alternativa",
          titolo: DEFECT_TITLES.conseguenza_senza_alternativa,
          dettaglio: `La conseguenza ${e.id} non dichiara il campo «di»: non si sa da quale alternativa discenda.`,
          perche: DEFECT_WHY.conseguenza_senza_alternativa,
          dove: perDove(e),
        });
      } else if (!alternativaById.has(e.di)) {
        difetti.push({
          kind: "difetto",
          code: "conseguenza_senza_alternativa",
          titolo: DEFECT_TITLES.conseguenza_senza_alternativa,
          dettaglio: `La conseguenza ${e.id} dice di discendere da «${e.di}», che non è un'alternativa dichiarata.`,
          perche: DEFECT_WHY.conseguenza_senza_alternativa,
          dove: perDove(e),
        });
      }
    }

    // dipendenze dichiarate: riferimento rotto, e ordine fra dimensioni
    for (const d of e.dipendeDa) {
      const target = idx.get(d);
      if (!target) {
        difetti.push({
          kind: "difetto",
          code: "riferimento_ignoto",
          titolo: DEFECT_TITLES.riferimento_ignoto,
          dettaglio: `L'elemento ${e.id} dichiara di dipendere da «${d}», che non esiste: la dipendenza non porta da nessuna parte.`,
          perche: DEFECT_WHY.riferimento_ignoto,
          dove: perDove(e),
        });
        continue;
      }
      if (ORDINE_DIMENSIONE[target.dimensione] > ORDINE_DIMENSIONE[e.dimensione]) {
        sospetti.push({
          kind: "sospetto",
          code: "dipendenza_retrograda",
          titolo: SUSPECT_TITLES.dipendenza_retrograda,
          dettaglio: `L'elemento ${etichetta(e)} dipende da ${etichetta(target)}: la dipendenza risale l'ordine delle dimensioni, perché ${DIMENSIONE_CARATTERE[target.dimensione]} sta a valle di ${DIMENSIONE_CARATTERE[e.dimensione]}.`,
          perche: SUSPECT_WHY.dipendenza_retrograda,
          dove: perDove(e),
        });
      }
    }
  }

  // ---------- LACUNE ----------

  const descrittive = tutti.filter(isDescrittiva);
  if (tutti.length > 0 && descrittive.length === 0) {
    lacune.push({
      kind: "lacuna",
      code: "manca_dato_empirico",
      titolo: GAP_TITLES.manca_dato_empirico,
      dettaglio:
        "Nessun elemento descrive il mondo o le condizioni: non c'è un solo ente, una relazione, una condizione o un perimetro dichiarato su cui una persona esterna possa obiettare nel merito.",
      perche: GAP_WHY.manca_dato_empirico,
      dove: { tipo: "ragionamento" },
      obiezioniUmane: countObjections("manca_dato_empirico"),
    });
  } else {
    for (const e of descrittive) {
      if (e.fonte === null && e.dipendeDa.length === 0) {
        lacune.push({
          kind: "lacuna",
          code: "manca_dato_empirico",
          titolo: GAP_TITLES.manca_dato_empirico,
          dettaglio: `L'elemento ${etichetta(e)} afferma qualcosa sul mondo ma non cita una fonte e non poggia su nessun altro elemento.`,
          perche: GAP_WHY.manca_dato_empirico,
          dove: perDove(e),
          obiezioniUmane: countObjections("manca_dato_empirico", e.id),
        });
      }
    }
  }

  const conseguenze = tutti.filter((e) => e.natura === "conseguenza");
  if (tutti.length > 0 && conseguenze.length === 0) {
    lacune.push({
      kind: "lacuna",
      code: "manca_conseguenza",
      titolo: GAP_TITLES.manca_conseguenza,
      dettaglio:
        "Nessuna «conseguenza» è dichiarata in Decision: il ragionamento non dice che cosa le alternative produrranno, né per chi.",
      perche: GAP_WHY.manca_conseguenza,
      dove: { tipo: "ragionamento" },
      obiezioniUmane: countObjections("manca_conseguenza"),
    });
  }
  for (const a of decisione) {
    const sue = conseguenze.filter((c) => c.di === a.id);
    if (sue.length === 0) {
      lacune.push({
        kind: "lacuna",
        code: "manca_conseguenza",
        titolo: GAP_TITLES.manca_conseguenza,
        dettaglio: `L'alternativa ${a.id} non ha alcuna conseguenza stimata: nessun elemento di natura «conseguenza» la nomina nel campo «di».`,
        perche: GAP_WHY.manca_conseguenza,
        dove: perDove(a),
        obiezioniUmane: countObjections("manca_conseguenza", a.id),
      });
    }
  }

  if (tutti.length > 0 && decisione.length === 0) {
    lacune.push({
      kind: "lacuna",
      code: "manca_alternativa",
      titolo: GAP_TITLES.manca_alternativa,
      dettaglio:
        "Nessuna alternativa è nominata: non risulta né quale altra strada fosse possibile né perché sia stata esclusa.",
      perche: GAP_WHY.manca_alternativa,
      dove: { tipo: "ragionamento" },
      obiezioniUmane: countObjections("manca_alternativa"),
    });
  } else if (decisione.length === 1) {
    lacune.push({
      kind: "lacuna",
      code: "manca_alternativa",
      titolo: GAP_TITLES.manca_alternativa,
      dettaglio: `È nominata una sola alternativa (${decisione[0].id}): senza un termine di confronto, la scelta non mostra che cosa sia stato escluso.`,
      perche: GAP_WHY.manca_alternativa,
      dove: perDove(decisione[0]),
      obiezioniUmane: countObjections("manca_alternativa", decisione[0].id),
    });
  }
  for (const a of decisione) {
    if (!a.adottata && a.scartata === null) {
      lacune.push({
        kind: "lacuna",
        code: "manca_alternativa",
        titolo: GAP_TITLES.manca_alternativa,
        dettaglio: `L'alternativa ${a.id} è nominata ma non è detto perché sia stata scartata.`,
        perche: GAP_WHY.manca_alternativa,
        dove: perDove(a),
        obiezioniUmane: countObjections("manca_alternativa", a.id),
      });
    }
  }

  if (tutti.length > 0 && rag.interessati.length === 0) {
    lacune.push({
      kind: "lacuna",
      code: "manca_interesse",
      titolo: GAP_TITLES.manca_interesse,
      dettaglio: "Nessun «interessato» è dichiarato: il ragionamento non nomina chi è toccato dalla decisione.",
      perche: GAP_WHY.manca_interesse,
      dove: { tipo: "ragionamento" },
      obiezioniUmane: countObjections("manca_interesse"),
    });
  } else if (rag.interessati.length) {
    const toccati = new Set(tutti.flatMap((e) => e.tocca));
    for (const i of rag.interessati) {
      if (!toccati.has(i.id)) {
        lacune.push({
          kind: "lacuna",
          code: "manca_interesse",
          titolo: GAP_TITLES.manca_interesse,
          dettaglio: `«${i.nome}» è dichiarato come interessato ma nessun elemento lo tocca: l'interesse è nominato e poi dimenticato.`,
          perche: GAP_WHY.manca_interesse,
          dove: { tipo: "interessato", id: i.id },
          obiezioniUmane: countObjections("manca_interesse", i.id),
        });
      }
    }
    const toccaDallaDecisione = tutti.some(
      (e) => e.dimensione === "decision" && e.tocca.length > 0
    );
    if (!toccaDallaDecisione && decisione.length > 0) {
      lacune.push({
        kind: "lacuna",
        code: "manca_interesse",
        titolo: GAP_TITLES.manca_interesse,
        dettaglio: "Nessun elemento di Decision dice chi tocca: la scelta non dice a chi è rivolta.",
        perche: GAP_WHY.manca_interesse,
        dove: { tipo: "ragionamento" },
        obiezioniUmane: countObjections("manca_interesse", "decisione"),
      });
    }
  }

  const obiettivi = tuttiObiettivi(rag);
  const vincoli = tutti.filter((e) => e.natura === "vincolo");
  if (tutti.length > 0 && obiettivi.length === 0) {
    lacune.push({
      kind: "lacuna",
      code: "manca_valore",
      titolo: GAP_TITLES.manca_valore,
      dettaglio:
        obiettivi.length === 0 && vincoli.length === 0
          ? "La dimensione Problem è vuota: non c'è alcun obiettivo né alcun vincolo, cioè nessun criterio dichiarato che renda preferibile una soluzione."
          : "Non c'è alcun «obiettivo» in Problem: i vincoli dicono che cosa non si può fare, non che cosa si vuole ottenere.",
      perche: GAP_WHY.manca_valore,
      dove: { tipo: "ragionamento" },
      obiezioniUmane: countObjections("manca_valore"),
    });
  }

  for (const o of obiettivi) {
    const valutato = decisione.some((a) => a.valuta.includes(o.id));
    if (!valutato) {
      lacune.push({
        kind: "lacuna",
        code: "manca_obiettivo_valutato",
        titolo: GAP_TITLES.manca_obiettivo_valutato,
        dettaglio: `L'obiettivo ${o.id} è dichiarato in Problem ma nessuna alternativa lo elenca nel proprio «valuta»: il criterio è scritto e non usato.`,
        perche: GAP_WHY.manca_obiettivo_valutato,
        dove: perDove(o),
        obiezioniUmane: countObjections("manca_obiettivo_valutato", o.id),
      });
    }
  }
  for (const a of decisione) {
    if (a.valuta.length === 0) {
      lacune.push({
        kind: "lacuna",
        code: "manca_valuta",
        titolo: GAP_TITLES.manca_valuta,
        dettaglio: `L'alternativa ${a.id} non dichiara il campo «valuta»: non dice rispetto a quali obiettivi sia stata giudicata.`,
        perche: GAP_WHY.manca_valuta,
        dove: perDove(a),
        obiezioniUmane: countObjections("manca_valuta", a.id),
      });
    }
  }

  for (const s of tutti.filter((e) => e.natura === "scenario")) {
    if (s.sostegno === null) {
      lacune.push({
        kind: "lacuna",
        code: "manca_sostegno_scenario",
        titolo: GAP_TITLES.manca_sostegno_scenario,
        dettaglio: `Lo scenario ${s.id} non dichiara il grado di sostegno: non si sa se sia stimato, plausibile o speculativo.`,
        perche: GAP_WHY.manca_sostegno_scenario,
        dove: perDove(s),
        obiezioniUmane: countObjections("manca_sostegno_scenario", s.id),
      });
    }
  }

  // ---------- LACUNE di attribuzione e di replica ----------

  // Un'obiezione registrata e mai affrontata: nessun elemento dichiara di
  // rispondervi. (Una replica che punta altrove è un difetto, non una lacuna:
  // il documento ha provato a rispondere, ma al posto sbagliato.)
  for (const o of tutti) {
    if (o.obietta.length === 0) continue;
    const replicata = tutti.some((e) => e.rispondeA === o.id);
    if (!replicata) {
      lacune.push({
        kind: "lacuna",
        code: "obiezione_non_affrontata",
        titolo: GAP_TITLES.obiezione_non_affrontata,
        dettaglio: `L'elemento ${etichetta(o)} obietta a ${o.obietta.map((x) => `«${x}»`).join(", ")}, ma nessun elemento dichiara di rispondervi con «risponde a ${o.id}»: l'obiezione resta senza replica.`,
        perche: GAP_WHY.obiezione_non_affrontata,
        dove: perDove(o),
        obiezioniUmane: countObjections("obiezione_non_affrontata", o.id),
      });
    }
  }

  // Una fonte dichiarata in apertura e mai richiamata da nessun elemento.
  // Un documento è «richiamato» se un elemento ne cita l'indirizzo, oppure ne
  // nomina l'id o il titolo nel proprio campo «fonte». Senza indirizzo e senza
  // nome nel testo non c'è modo, strutturalmente, di legarli: in quel caso il
  // documento resta non richiamato, ed è il reperto giusto.
  const citatoDa = (d: (typeof rag.documenti)[number]): Elemento | undefined =>
    tutti.find(
      (e) =>
        e.fonte !== null &&
        ((d.url !== null && e.fonteUrl === d.url) ||
          e.fonte.includes(d.id) ||
          (d.titolo.length > 12 && e.fonte.includes(d.titolo)))
    );
  for (const d of rag.documenti) {
    if (!citatoDa(d)) {
      lacune.push({
        kind: "lacuna",
        code: "fonte_mai_citata",
        titolo: GAP_TITLES.fonte_mai_citata,
        dettaglio:
          d.url !== null
            ? `Il documento «${d.id}» (${d.url}) è dichiarato in apertura ma nessun elemento lo richiama: né l'indirizzo né il nome compaiono in un campo «fonte».`
            : `Il documento «${d.id}» è dichiarato in apertura ma nessun elemento lo richiama nel proprio campo «fonte».`,
        perche: GAP_WHY.fonte_mai_citata,
        dove: { tipo: "ragionamento" },
        obiezioniUmane: countObjections("fonte_mai_citata", d.id),
      });
    }
  }

  // ---------- FALLACIE ----------

  // F1 — una Decision che poggia solo su premesse descrittive/modal
  for (const a of decisione) {
    const catena = chiudiDipendenze(rag, a.dipendeDa).filter((x) => x.id !== a.id);
    if (catena.length === 0) continue;
    const normative = catena.filter((x) => x.dimensione === "problem");
    if (normative.length === 0 && catena.every(isPremessaDiMondo)) {
      fallacie.push({
        kind: "fallacia",
        code: "prescrittivo_da_descrittivo",
        titolo: FALLACY_TITLES.prescrittivo_da_descrittivo,
        dettaglio: `L'alternativa ${a.id}${a.adottata ? " (adottata)" : ""} dipende soltanto da ${catena
          .map(etichetta)
          .join(", ")}: nessuno di questi elementi esprime un criterio di Problem.`,
        perche: FALLACY_WHY.prescrittivo_da_descrittivo,
        dove: perDove(a),
        obiezioniUmane: countObjections("prescrittivo_da_descrittivo", a.id),
      });
    }
  }

  // F2 — valore travestito da fatto
  for (const e of tutti) {
    if (!isPremessaDiMondo(e)) continue;
    const trovate = containsAny(e.testo, LESSICO_VALUTATIVO);
    if (trovate.length > 0) {
      fallacie.push({
        kind: "fallacia",
        code: "valore_travestito",
        titolo: FALLACY_TITLES.valore_travestito,
        dettaglio: `L'elemento ${etichetta(e)} usa lessico valutativo: ${trovate
          .map((w) => `«${w}»`)
          .join(", ")}.`,
        perche: FALLACY_WHY.valore_travestito,
        dove: perDove(e),
        obiezioniUmane: countObjections("valore_travestito", e.id),
      });
    }
  }

  // F3 — circolarità sulle dipendenze dichiarate
  const visitato = new Set<string>();
  const inPila = new Set<string>();
  const percorso: string[] = [];
  const cicli: string[][] = [];
  const dfs = (id: string) => {
    if (inPila.has(id)) {
      const inizio = percorso.indexOf(id);
      if (inizio >= 0) cicli.push([...percorso.slice(inizio), id]);
      return;
    }
    if (visitato.has(id)) return;
    visitato.add(id);
    inPila.add(id);
    percorso.push(id);
    const el = idx.get(id);
    if (el) for (const next of el.dipendeDa) if (idx.has(next)) dfs(next);
    percorso.pop();
    inPila.delete(id);
  };
  for (const e of tutti) dfs(e.id);
  const vistiCicli = new Set<string>();
  for (const c of cicli) {
    const chiave = [...c].sort().join("|");
    if (vistiCicli.has(chiave)) continue;
    vistiCicli.add(chiave);
    const primo = idx.get(c[0]);
    fallacie.push({
      kind: "fallacia",
      code: "circolarita",
      titolo: FALLACY_TITLES.circolarita,
      dettaglio: `Catena di dipendenze circolare: ${c.join(" → ")}.`,
      perche: FALLACY_WHY.circolarita,
      dove: primo ? perDove(primo) : { tipo: "ragionamento" },
      obiezioniUmane: countObjections("circolarita", c[0]),
    });
  }

  // F4 — assunzione non dichiarata
  // (a) premessa di mondo dentro la catena di una decisione, senza fonte e senza
  //     sostegno proprio, e non dichiarata assunzione
  const premesseInCatena = new Map<string, Elemento>();
  for (const a of decisione) {
    for (const x of chiudiDipendenze(rag, a.dipendeDa)) {
      if (x.id !== a.id) premesseInCatena.set(x.id, x);
    }
  }
  for (const e of premesseInCatena.values()) {
    if (isPremessaDiMondo(e) && e.fonte === null && e.dipendeDa.length === 0 && e.natura !== "assunzione") {
      fallacie.push({
        kind: "fallacia",
        code: "assunzione_non_dichiarata",
        titolo: FALLACY_TITLES.assunzione_non_dichiarata,
        dettaglio: `L'elemento ${etichetta(e)} entra nella catena di una decisione come affermazione sul mondo, ma non ha fonte e non dipende da altro: è un'assunzione, e non è dichiarata come tale.`,
        perche: FALLACY_WHY.assunzione_non_dichiarata,
        dove: perDove(e),
        obiezioniUmane: countObjections("assunzione_non_dichiarata", e.id),
      });
    }
  }
  // (b) lessico di ciò che si dà per scontato, in un elemento che non è assunzione
  for (const e of tutti) {
    if (e.natura === "assunzione") continue;
    const trovate = containsAny(e.testo, LESSICO_ASSUNTO);
    if (trovate.length > 0) {
      fallacie.push({
        kind: "fallacia",
        code: "assunzione_non_dichiarata",
        titolo: FALLACY_TITLES.assunzione_non_dichiarata,
        dettaglio: `L'elemento ${e.id} dà per scontato qualcosa (${trovate
          .map((w) => `«${w}»`)
          .join(", ")}) senza essere dichiarato «assunzione».`,
        perche: FALLACY_WHY.assunzione_non_dichiarata,
        dove: perDove(e),
        obiezioniUmane: countObjections("assunzione_non_dichiarata", e.id),
      });
    }
  }

  // ---------- STANTII ----------
  // Propaga dai soli elementi che il testo dichiara cambiati; gli elementi che
  // l'autore ha già riallineato non sono stantii.
  const cambiati = tutti.filter((e) => e.cambiato !== null).map((e) => e.id);
  if (cambiati.length) {
    for (const s of propagazione(rag, cambiati)) {
      const el = idx.get(s.id);
      if (!el) continue;
      if (el.cambiato !== null || el.allineato) continue;
      stantii.push({
        kind: "stantio",
        code: "elemento_stantio",
        titolo: STALE_TITLES.elemento_stantio,
        dettaglio: `${etichetta(el)} è stantio: dipende da ${s.via
          .slice(0, -1)
          .join(" → ")}, che è cambiato. Percorso: ${s.via.join(" → ")}.`,
        perche: STALE_WHY.elemento_stantio,
        dove: perDove(el),
        obiezioniUmane: countObjections("elemento_stantio", el.id),
      });
    }
  }

  // ---------- ordinamento e conteggi ----------
  const chiave = (f: Finding): number => (f.dove.tipo === "elemento" ? f.dove.line : 0);
  for (const arr of [lacune, fallacie, difetti, sospetti, stantii]) arr.sort((a, b) => chiave(a) - chiave(b));

  const conteggi: Record<string, number> = {};
  for (const f of [...lacune, ...fallacie, ...difetti, ...sospetti, ...stantii]) {
    conteggi[f.code] = (conteggi[f.code] ?? 0) + 1;
  }

  return { lacune, fallacie, difetti, sospetti, stantii, conteggi };
}

export function findingTitle(code: FindingCode): string {
  return (
    (GAP_TITLES as Record<string, string>)[code] ??
    (FALLACY_TITLES as Record<string, string>)[code] ??
    (DEFECT_TITLES as Record<string, string>)[code] ??
    (SUSPECT_TITLES as Record<string, string>)[code] ??
    (STALE_TITLES as Record<string, string>)[code] ??
    code
  );
}

export function findingWhy(code: FindingCode): string {
  return (
    (GAP_WHY as Record<string, string>)[code] ??
    (FALLACY_WHY as Record<string, string>)[code] ??
    (DEFECT_WHY as Record<string, string>)[code] ??
    (SUSPECT_WHY as Record<string, string>)[code] ??
    (STALE_WHY as Record<string, string>)[code] ??
    ""
  );
}

export const ALL_GAP_CODES: GapCode[] = [
  "manca_dato_empirico",
  "manca_conseguenza",
  "manca_alternativa",
  "manca_interesse",
  "manca_valore",
  "manca_sostegno_scenario",
  "manca_obiettivo_valutato",
  "manca_valuta",
  "obiezione_non_affrontata",
  "fonte_mai_citata",
];

export const ALL_FALLACY_CODES: FallacyCode[] = [
  "prescrittivo_da_descrittivo",
  "valore_travestito",
  "circolarita",
  "assunzione_non_dichiarata",
];

export const ALL_DEFECT_CODES: DefectCode[] = [
  "riferimento_ignoto",
  "identificatore_duplicato",
  "elemento_senza_testo",
  "campo_non_ammesso",
  "fonte_ignota",
  "conseguenza_senza_alternativa",
  "nessun_elemento",
  "nessuna_decisione",
  "decisione_ambigua",
  "tipo_mancante",
  "replica_fuori_posto",
  "fonte_non_dichiarata",
];

export const ALL_SUSPECT_CODES: SuspectCode[] = ["dipendenza_retrograda"];
export const ALL_STALE_CODES: StaleCode[] = ["elemento_stantio"];

/** L'elemento adottato, se c'è: comodo per l'interfaccia. */
export function decisioneAdottata(rag: Ragionamento): Elemento | null {
  return adottata(rag);
}

export interface ElementoConReperti {
  elemento: Elemento;
  reperti: Finding[];
}

/** Raggruppa i reperti per elemento, per attaccarli dove riguardano. */
export function repertiPerElemento(report: Report): Map<string, Finding[]> {
  const m = new Map<string, Finding[]>();
  for (const f of [
    ...report.lacune,
    ...report.fallacie,
    ...report.difetti,
    ...report.sospetti,
    ...report.stantii,
  ]) {
    if (f.dove.tipo !== "elemento") continue;
    const arr = m.get(f.dove.id) ?? [];
    arr.push(f);
    m.set(f.dove.id, arr);
  }
  return m;
}
