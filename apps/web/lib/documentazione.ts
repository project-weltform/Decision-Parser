// La documentazione consultabile, come dati e non come prosa sparsa nell'HTML.
//
// Perché un modulo: la pagina `/documentazione` deve dire il vero anche fra sei
// mesi. Tutto ciò che il codice può dettare — l'elenco dei codici dei reperti,
// i titoli, le spiegazioni stabili, le nature, i campi ammessi per ciascuna
// natura, i nomi dei campi — viene letto da `@ragio/core` a runtime. Qui resta
// solo ciò che il codice non sa: che cosa fare quando un reperto compare, e
// che cosa significhi un campo per chi scrive un caso.
//
// Il legame che non si può lasciare all'onestà di chi scrive è quello fra i
// codici del validatore e i codici documentati: `ALL_*_CODES` è la lista vera,
// `REGISTRO_REPERTI` è costruito da essa, e un test
// (`lib/test/documentazione.test.ts`) fallisce se il validatore guadagna un
// codice che la documentazione non spiega, o se la documentazione parla di un
// codice che il validatore non produce.

import {
  ALL_DEFECT_CODES,
  ALL_FALLACY_CODES,
  ALL_GAP_CODES,
  ALL_STALE_CODES,
  ALL_SUSPECT_CODES,
  CAMPI_PER_NATURA,
  NATURA_LABEL,
  NATURE,
  NOME_CAMPO,
  findingTitle,
  findingWhy,
  type FindingCode,
  type FindingKind,
  type Natura,
  type Ragionamento,
} from "@ragio/core";

// ---------- i cinque tipi di reperto ----------

export const KIND_LABEL: Record<FindingKind, string> = {
  lacuna: "lacuna",
  fallacia: "fallacia",
  difetto: "difetto",
  sospetto: "sospetto",
  stantio: "stantio",
};

export const KIND_DESCRIZIONE: Record<FindingKind, string> = {
  lacuna:
    "Una parte della struttura che la decisione avrebbe dovuto portare e non porta: manca un dato, una conseguenza, un criterio. Non è un errore di scrittura, è un'assenza.",
  fallacia:
    "Un passaggio del ragionamento che non regge come è scritto: una conclusione che non discende dalle premesse, un valore presentato come fatto, un giro circolare. Il validatore riconosce la forma, non la verità.",
  difetto:
    "Un guasto tecnico del documento: un nome che non esiste, un campo scritto dove non appartiene, due elementi con lo stesso nome. Riguarda il testo, non il merito della decisione.",
  sospetto:
    "Qualcosa che è legittimo ma insolito, e che chi legge farebbe bene a guardare: il validatore non lo dichiara sbagliato. È un'osservazione, non un errore.",
  stantio:
    "Un elemento costruito su qualcosa che l'autore ha dichiarato cambiato e che nessuno ha ancora riletto. Non è un errore: è un promemoria. Anche questo è un'osservazione, non un errore.",
};

/** L'ordine con cui la pagina e l'interfaccia mostrano i tipi. */
export const ORDINE_KIND: FindingKind[] = ["lacuna", "fallacia", "difetto", "sospetto", "stantio"];

// ---------- i campi del linguaggio ----------

export interface CampoDoc {
  /** la chiave interna, quella usata da `CAMPI_PER_NATURA` */
  chiave: string;
  /** come si scrive */
  forma: string;
  /** a che cosa serve, per chi scrive un caso */
  spiega: string;
}

/** La parola come compare nel testo: «dipende da» per la chiave `dipendeDa`. */
export function parolaDelCampo(chiave: string): string {
  return NOME_CAMPO[chiave] ?? chiave;
}

export const CAMPI: CampoDoc[] = [
  {
    chiave: "dice",
    forma: 'dice "il testo dell\'elemento"',
    spiega:
      "Il contenuto dell'elemento: che cosa afferma, in una frase che una persona esterna possa contestare. Senza «dice» l'elemento è dichiarato ma vuoto, e il validatore lo segnala come difetto.",
  },
  {
    chiave: "fonte",
    forma: 'fonte "riferimento" @ https://indirizzo',
    spiega:
      "Da dove viene l'affermazione. L'indirizzo è facoltativo, il riferimento no: chi legge deve poter risalire a ciò che l'elemento gli attribuisce. Gli indirizzi citati dovrebbero comparire fra i «documento» dichiarati in apertura.",
  },
  {
    chiave: "dipendeDa",
    forma: "dipende da nome1, nome2",
    spiega:
      "La dipendenza dichiarata dall'autore: se nome1 cambia, questo elemento va riletto. Non è inferita dal sistema: se non la scrivi, la struttura non sa che l'elemento poggia su quello.",
  },
  {
    chiave: "sostegno",
    forma: "sostegno stimata | plausibile | speculativa",
    spiega:
      "Quanto si crede a uno scenario. «stimata» poggia su un calcolo o una misura, «plausibile» è coerente con ciò che si sa senza calcolo, «speculativa» è un'ipotesi non sostenuta da nulla. Solo per gli scenari.",
  },
  {
    chiave: "valuta",
    forma: "valuta nome_obiettivo, ...",
    spiega:
      "Su quali obiettivi un'alternativa è stata giudicata. È il legame fra la scelta e i criteri: senza, l'alternativa non dice rispetto a che cosa sia preferibile. Solo per le alternative.",
  },
  {
    chiave: "scartata",
    forma: 'scartata "perché è stata esclusa"',
    spiega:
      "Il motivo per cui un'alternativa non è stata scelta. Scegliere significa escludere: senza questo campo, chi legge non può valutare se lo scarto fosse fondato. Solo per le alternative non adottate.",
  },
  {
    chiave: "adottata",
    forma: "adottata",
    spiega:
      "Segna l'alternativa scelta. Non porta testo: la scelta è un fatto sulla struttura. Una sola alternativa per caso dovrebbe portarla, altrimenti il documento non dice che cosa è stato deciso.",
  },
  {
    chiave: "di",
    forma: "di nome_alternativa",
    spiega:
      "A quale alternativa appartiene una conseguenza. Senza, non si sa se la stima riguarda la strada presa o quella scartata. Solo per le conseguenze.",
  },
  {
    chiave: "cambiato",
    forma: 'cambiato "che cosa è cambiato"',
    spiega:
      "Dichiara che questo elemento non vale più come quando è stato scritto, e dice che cosa è cambiato. Da qui parte la propagazione: tutto ciò che dipende da lui diventa stantio.",
  },
  {
    chiave: "allineato",
    forma: "allineato",
    spiega:
      "Dichiara che l'elemento è stato riletto dopo un cambiamento a monte, e che regge ancora: smette di essere stantio. Non porta testo.",
  },
  {
    chiave: "tocca",
    forma: "tocca nome1, nome2",
    spiega:
      "Quali portatori di interesse l'elemento coinvolge. I nomi devono essere fra gli «interessato» dichiarati in apertura: un nome che non esiste è un difetto.",
  },
  {
    chiave: "obietta",
    forma: "obietta nome1, ...",
    spiega:
      "A quale elemento del documento si obietta: un'obiezione interna, scritta dall'autore contro una propria parte. Si può rispondere con «replica» sullo stesso elemento.",
  },
  {
    chiave: "rispondeA",
    forma: "risponde a nome_elemento",
    spiega:
      "A quale elemento che contiene «obietta» risponde questa replica. Il riferimento esplicito permette di controllare che la risposta affronti proprio quell'obiezione.",
  },
  {
    chiave: "replica",
    forma: 'replica "la risposta all\'obiezione"',
    spiega:
      "La risposta a un'obiezione interna. Obiezione e replica restano entrambe nel testo: la documentazione non cancella il dissenso, lo mostra.",
  },
];

/** I campi ammessi per una natura, come li scrive l'autore. */
export function campiLeggibili(natura: Natura): string[] {
  return CAMPI_PER_NATURA[natura].map((c) => NOME_CAMPO[c] ?? c).concat(["dice"]);
}

// ---------- le nature ----------

export const NATURA_SPIEGA: Record<Natura, string> = {
  entita: "un oggetto del mondo: una persona, un'opera, un fatto stabilito",
  relazione: "un legame fra entità: chi gestisce che cosa, che cosa dipende da che cosa",
  assunzione: "qualcosa che si dà per vero senza poterlo documentare",
  condizione: "uno stato del mondo che rende urgente o possibile la decisione",
  perimetro: "che cosa l'osservazione include e che cosa esclude",
  scenario: "un'evoluzione possibile del mondo, con il grado di sostegno che le si dà",
  criticita: "ciò che non va e che la decisione deve affrontare",
  obiettivo: "ciò che la decisione vuole ottenere: è anche il criterio di valutazione",
  vincolo: "ciò che la decisione non può violare",
  alternativa: "una strada possibile, con il criterio su cui la si giudica",
  conseguenza: "che cosa un'alternativa produrrà, e da quale alternativa discende",
  contesto: "il contesto storico o intellettuale in cui una teoria nasce o viene discussa",
  fatto: "un'affermazione descrittiva sul mondo collegata alla teoria",
  concetto: "un concetto usato o definito dalla teoria",
  metodo: "una procedura o pratica usata per descrivere o indagare un fenomeno",
  tesi: "un'affermazione centrale della teoria",
  premessa: "un'affermazione che un argomento usa come punto di partenza",
  argomento: "un insieme di ragioni che sostiene una tesi o una conclusione",
  obiezione: "una contestazione esplicita di una tesi o di un argomento",
  risposta: "una risposta dichiarata a un'obiezione",
  caso: "un esempio o esperimento mentale usato per illustrare o mettere alla prova una tesi",
};

export const NATURE_ORDINATE: Natura[] = NATURE;

// ---------- il registro dei reperti ----------

export interface RepertoDoc {
  code: FindingCode;
  kind: FindingKind;
  /** etichetta breve, la stessa che mostra l'interfaccia */
  titolo: string;
  /** perché è un problema strutturale: la spiegazione stabile del validatore */
  perche: string;
  /** che cosa fare quando lo si vede: questa parte non è nel codice */
  cosaFare: string;
}

/** Che cosa fare quando un reperto compare. Scritto per chi legge, non per chi programma. */
const COSA_FARE: Record<FindingCode, string> = {
  // lacune
  manca_dato_empirico:
    "Aggiungi una fonte all'elemento, oppure dichiara esplicitamente su quale altro elemento poggia. Se il dato non esiste, l'elemento va dichiarato «assunzione»: è legittimo non sapere, non lo è far passare per dato ciò che non lo è.",
  manca_conseguenza:
    "Aggiungi almeno una conseguenza per l'alternativa, con il campo «di». Se delle conseguenze non si sa nulla, scrivilo: «non stimata, e perché» è un'informazione, l'assenza no.",
  manca_alternativa:
    "Nomina almeno una strada alternativa a quella scelta, e per ciascuna scartata scrivi perché. Se davvero non ce n'erano altre, dichiaralo: «l'unica via praticabile, perché…» è un'argomentazione; il silenzio no.",
  manca_interesse:
    "Dichiara chi è toccato dalla decisione e fai in modo che almeno un elemento — meglio se di Decision — lo nomini in «tocca». Se un interessato è nominato e mai toccato, o è superfluo o manca l'elemento che lo riguarda.",
  manca_valore:
    "Scrivi in Problem almeno un obiettivo: che cosa la decisione vuole ottenere. I vincoli dicono che cosa non si può fare, non che cosa si vuole. Senza obiettivi non esiste criterio con cui confrontare le alternative.",
  manca_sostegno_scenario:
    "Aggiungi «sostegno» allo scenario, scegliendo fra stimata, plausibile e speculativa. Non è una formalità: è la differenza fra una previsione su cui si può scommettere e un'ipotesi.",
  manca_obiettivo_valutato:
    "O l'obiettivo è superfluo e va tolto, o manca il confronto: aggiungi l'obiettivo al «valuta» almeno di un'alternativa, e di' come ogni alternativa si comporta rispetto a esso.",
  manca_valuta:
    "Aggiungi «valuta» all'alternativa, elencando gli obiettivi su cui la si è giudicata. Se la scelta non è stata fatta su obiettivi ma su altro, quel «altro» è un obiettivo e va scritto in Problem.",
  obiezione_non_affrontata:
    "Aggiungi un elemento che risponda a questa obiezione, con «risponde a» seguito dall'id dell'elemento che obietta e una «replica» che espliciti la risposta. Se l'obiezione resta aperta, lasciala visibile: il reperto segnala un dissenso non affrontato, non impone di chiuderlo.",
  fonte_mai_citata:
    "Richiama il documento nel campo «fonte» di almeno un elemento, usando il suo id, titolo o indirizzo. Se il documento non sostiene nessuna affermazione del caso, rimuovilo dall'intestazione.",
  // fallacie
  prescrittivo_da_descrittivo:
    "Cerca il passaggio mancante: quale obiettivo o vincolo di Problem rende doverosa questa scelta? Aggiungilo alla catena delle dipendenze, oppure dichiara che la decisione non si regge su un criterio ma su altro — e di' su che cosa.",
  valore_travestito:
    "Guarda la parola segnalata: è un giudizio o un fatto? Se è un giudizio, spostalo in un obiettivo di Problem, dove può essere contestato; se è un fatto, togli il lessico valutativo o citalo come citazione fra virgolette. Il reperto può sbagliare: verifica prima.",
  circolarita:
    "Rompi il giro: uno degli elementi della catena deve poggiare su qualcosa di esterno a essa. Di solito è la premessa che va cercata fuori — una fonte, un assunzione dichiarata — non un altro elemento che la presuppone.",
  assunzione_non_dichiarata:
    "Se l'affermazione è un'assunzione, dichiarala: natura «assunzione», oppure una fonte che la sostenga. Il lessico segnalato («si presume», «di norma») va sostituito con una dichiarazione esplicita di ciò che si sta dando per scontato.",
  // difetti
  riferimento_ignoto:
    "Correggi il nome o crea l'elemento che manca. Se il riferimento era a un elemento cancellato, togli la parola dal campo: un nome inesistente non porta da nessuna parte.",
  identificatore_duplicato:
    "Rinomina uno dei due: gli identificatori sono l'unico modo con cui gli elementi si richiamano, e due nomi uguali rendono ambigui tutti i riferimenti.",
  elemento_senza_testo:
    "Scrivi il «dice», oppure togli l'elemento: un elemento vuoto occupa un posto nella struttura senza dire nulla.",
  campo_non_ammesso:
    "Sposta il campo sull'elemento giusto, o cambia la natura dell'elemento. Il campo è stato ignorato: il documento non dice quello che sembra dire, e chi legge crederebbe a un legame che non esiste.",
  fonte_ignota:
    "Aggiungi il «documento» in apertura con quell'indirizzo, oppure togli l'indirizzo dall'elemento. Le fonti si dichiarano una volta sola, così chiunque può ritrovarle.",
  conseguenza_senza_alternativa:
    "Aggiungi «di» alla conseguenza, indicando l'alternativa a cui appartiene, oppure correggi il nome se punta a qualcosa che non è un'alternativa.",
  nessun_elemento:
    "Il documento non è ancora un caso: servono elementi nelle cinque dimensioni. Comincia da Reality — che cosa c'è — e da Problem — che cosa non va.",
  nessuna_decisione:
    "Manca la parte prescrittiva: scrivi almeno un'alternativa (natura «alternativa») e la conseguenza che produrrebbe. Un testo che descrive il mondo e non sceglie nulla non è una decisione.",
  decisione_ambigua:
    "Lascia «adottata» su una sola alternativa. Se più strade sono state prese insieme, sono una sola alternativa descritta in modo composito; se erano incompatibili, il documento deve dire quale ha prevalso.",
  tipo_mancante:
    "Aggiungi all'intestazione «tipo» con uno dei valori ammessi: politica, regolatoria, clinica, tecnica, etica, aziendale o esempio. Usa «esempio» per un caso inventato: il tipo rende confrontabili i conteggi del corpus.",
  replica_fuori_posto:
    "Aggiungi «risponde a» con l'id dell'elemento che contiene l'obiezione e verifica che quell'elemento abbia «obietta». Se non c'è una vera risposta, rimuovi «replica» invece di collegarla a un elemento diverso.",
  fonte_non_dichiarata:
    "Dichiara le fonti con righe «documento» nell'intestazione, poi richiama ogni fonte pertinente nel campo «fonte» degli elementi. In alternativa, rimuovi le citazioni che non puoi documentare.",
  // sospetti
  dipendenza_retrograda:
    "Chiediti se la dipendenza è davvero nel verso che hai scritto: spesso l'elemento a valle non dipende da quello a monte, ma lo presuppone, e il legame va scritto nell'altro senso. Se è voluto, lascialo: è un sospetto, non un errore, e chi legge deve solo sapere che il monte dipende dal valle.",
  // stantii
  elemento_stantio:
    "Rileggi l'elemento alla luce del cambiamento a monte. Se regge, marcalo «allineato»; se non regge più, riscrivilo. Non cancellare la marca «cambiato» a monte per far sparire l'avviso: è il modo più rapido per perdere la traccia di che cosa è cambiato.",
};

function buildRegistro(): RepertoDoc[] {
  const gruppi: Array<[FindingKind, readonly FindingCode[]]> = [
    ["lacuna", ALL_GAP_CODES],
    ["fallacia", ALL_FALLACY_CODES],
    ["difetto", ALL_DEFECT_CODES],
    ["sospetto", ALL_SUSPECT_CODES],
    ["stantio", ALL_STALE_CODES],
  ];
  const fuori: RepertoDoc[] = [];
  for (const [kind, codici] of gruppi) {
    for (const code of codici) {
      fuori.push({
        code,
        kind,
        titolo: findingTitle(code),
        perche: findingWhy(code),
        cosaFare: COSA_FARE[code],
      });
    }
  }
  return fuori;
}

export const REGISTRO_REPERTI: RepertoDoc[] = buildRegistro();

export function repertoDoc(code: string): RepertoDoc | undefined {
  return REGISTRO_REPERTI.find((r) => r.code === code);
}

// ---------- i limiti dichiarati ----------

export interface Limite {
  titolo: string;
  testo: string;
}

export const LIMITI: Limite[] = [
  {
    titolo: "il validatore è sintattico",
    testo:
      "Non verifica mai che una fonte esista, che dica quello che le si attribuisce, o che un dato sia vero. Controlla la forma della giustificazione, non il suo contenuto. Un elemento può citare una fonte falsa, o una fonte vera che dice il contrario: il validatore non lo vede.",
  },
  {
    titolo: "la copertura degli interessi è un conteggio",
    testo:
      "Sa dire che un interessato dichiarato non è toccato da nessuno. Non sa dire che manca un interessato che nessuno ha pensato di dichiarare — che è la lacuna più importante di una decisione politica, e resta fuori dalla portata di un controllo strutturale. È il punto in cui serve una persona, ed è la ragione per cui le obiezioni umane sono parte dello strumento.",
  },
  {
    titolo: "lo stato stantio dipende dall'onestà di chi scrive",
    testo:
      "Le marche «cambiato» e «allineato» le mette l'autore. Se un elemento cambia e nessuno lo dichiara, la propagazione non parte e gli elementi a valle restano apparentemente validi. La marca «cambiato» è essa stessa un'affermazione da controllare, non un fatto rilevato.",
  },
  {
    titolo: "il registro delle obiezioni non ha autenticazione",
    testo:
      "L'attribuzione è dichiarata, non certificata: chi scrive dice il proprio nome, e il sistema non ha modo di verificarlo. Per un uso di ricerca va bene — l'obiezione è un dato da analizzare, non una firma — ma non si può usare come prova di chi ha detto che cosa.",
  },
  {
    titolo: "lo storico non ha etichette e cresce senza limite",
    testo:
      "Ogni salvataggio conserva una copia integrale del caso in .data/storico/<caso>/, con il momento UTC nel nome e nient'altro: nessun autore, nessuna etichetta, nessun messaggio di salvataggio. Non c'è cancellazione né potatura: cento salvataggi sono cento file, ognuno con il caso intero.",
  },
  {
    titolo: "il salvataggio con più finestre richiede di copiare a mano",
    testo:
      "Il salvataggio rifiuta di sovrascrivere un file che è cambiato altrove dopo la lettura, e questo è il comportamento corretto: nessuno perde il lavoro. Ma la bozza rifiutata resta in memoria e non si fonde con quella nuova: bisogna copiare a mano il testo che interessa e ricaricare. Il rifiuto è la protezione, non la soluzione.",
  },
  {
    titolo: "il confronto è riga per riga",
    testo:
      "Un blocco spostato appare come una rimozione più un'aggiunta, non come uno spostamento; su testi molto lunghi l'allineamento degrada a «tutto tolto / tutto aggiunto».",
  },
  {
    titolo: "la vista d'insieme è un elenco, non un grafo",
    testo:
      "La scheda «insieme» mostra le cinque dimensioni con i loro elementi e ne segnala stantii e reperti, ma non disegna le frecce delle dipendenze: quelle si leggono selezionando un elemento nella scheda «contesto». Non c'è una vista completa del grafo, ed è una scelta: è proprio il grafo completo che rendeva illeggibile la versione precedente.",
  },
  {
    titolo: "il linguaggio è più povero dei ragionamenti che descrive",
    testo:
      "Ha una sola marca di cambiamento, non sa dire «quanto» è cambiato qualcosa, non ha quantificatori né confronti fra alternative: un'alternativa si valuta su obiettivi, non su quanto bene li soddisfi. Chi scrive deve mettere nel testo ciò che il linguaggio non sa esprimere, e chi legge deve saperlo cercare.",
  },
];

// ---------- esempi presi dai casi, a runtime ----------

/** Le righe di testo di ciascun elemento, dalla riga di apertura alla successiva. */
export function blocchiElementi(rag: Ragionamento, source: string): Map<string, string[]> {
  const righe = source.split("\n");
  const m = new Map<string, string[]>();
  const ordinati = [...rag.elementi].sort((a, b) => a.line - b.line);
  for (let i = 0; i < ordinati.length; i++) {
    const e = ordinati[i];
    const fine = i + 1 < ordinati.length ? ordinati[i + 1].line - 1 : righe.length;
    m.set(e.id, righe.slice(e.line - 1, fine));
  }
  return m;
}

/**
 * Le righe di apertura di un caso: da «ragionamento» fino alla riga prima del
 * primo «elemento», senza commenti e senza righe vuote. Calcolate dal testo,
 * non da indici fissi, così restano giuste se il caso cambia.
 */
export function intestazione(rag: Ragionamento, source: string): string {
  const righe = source.split("\n");
  const prima = Math.min(...rag.elementi.map((e) => e.line));
  const fine = Number.isFinite(prima) ? prima - 1 : righe.length;
  const fuori: string[] = [];
  let dentro = false;
  for (let i = 0; i < fine; i++) {
    const r = righe[i];
    if (!dentro && /^ragionamento\s/.test(r)) dentro = true;
    if (!dentro) continue;
    const senza = r.replace(/\s+$/, "");
    if (senza.trim() === "") continue;
    fuori.push(senza);
  }
  return fuori.join("\n");
}

export interface EsempioRiga {
  id: string;
  line: number;
  testo: string;
}

/**
 * Cerca una riga che apra un campo dentro un testo non parsabile — serve per i
 * casi superati, scritti nel vecchio modello, che restano l'unica fonte di
 * esempio per i campi che nessun caso del catalogo usa più.
 */
export function esempioGrezzo(
  source: string,
  parola: string,
  file: string
): (EsempioRiga & { file: string }) | null {
  const righe = source.split("\n");
  for (let i = 0; i < righe.length; i++) {
    const t = righe[i].trimStart();
    if (t === parola || t.startsWith(`${parola} `) || t.startsWith(`${parola}\t`)) {
      return { id: "", line: i + 1, testo: righe[i].trim(), file };
    }
  }
  return null;
}

/**
 * La prima riga di un caso che usa un campo, con l'elemento a cui appartiene.
 * Serve a mostrare nella documentazione la sintassi vera, non una inventata:
 * quella riga è la riga del file, con la sua indentazione.
 */
export function esempioDiCampo(rag: Ragionamento, source: string, parola: string): EsempioRiga | null {
  const blocchi = blocchiElementi(rag, source);
  const ordinati = [...rag.elementi].sort((a, b) => a.line - b.line);
  for (const e of ordinati) {
    const righe = blocchi.get(e.id) ?? [];
    for (let i = 1; i < righe.length; i++) {
      const t = righe[i].trimStart();
      if (t === parola || t.startsWith(`${parola} `) || t.startsWith(`${parola}\t`)) {
        return { id: e.id, line: e.line + i, testo: righe[i].trim() };
      }
    }
  }
  return null;
}
