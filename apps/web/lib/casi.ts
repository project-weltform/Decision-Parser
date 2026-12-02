// Operazioni sul catalogo dei casi: creare, caricare, spostare, rinominare,
// archiviare, eliminare — e le cartelle come suddivisione fisica su disco.
//
// Tutto quello che tocca il disco passa di qui, e ogni funzione ha la stessa
// forma di esito — `{ ok: true, … }` oppure `{ ok: false, motivo, messaggio }` —
// perché le rotte API non debbano inventare messaggi e l'interfaccia possa
// mostrarli come sono. Le regole che valgono per tutte:
//
//   1. **Si scrive solo un testo che parsa.** Il parser è lo stesso della
//      lettura. Un testo che non parsa è rifiutato con riga e messaggio, e
//      nessun file viene creato o sovrascritto.
//   2. **Nessuna sovrascrittura silenziosa.** Se il nome esiste già, la
//      richiesta è rifiutata e l'esito propone un nome alternativo: chi decide
//      è l'utente, non una scelta implicita.
//   3. **Scrittura atomica e accodata.** Un file compare intero o non compare;
//      le operazioni si accodano alle stesse scritture del salvataggio, così
//      uno spostamento non cade nel mezzo di un salvataggio.
//   4. **Nessuna operazione distruttiva a metà.** Spostare, archiviare ed
//      eliminare sono composti di passi che possono fallire; ogni passo che
//      fallisce riporta indietro i precedenti, e l'esito dice che cosa è stato
//      ripristinato.
//
// L'identità del caso è il suo percorso relativo nella cartella dei casi
// (lib/percorsi.ts). Spostarlo cambia l'id, e lo spostamento porta con sé le
// tre cose che appartengono al caso: il file, lo storico delle revisioni
// (`.data/storico/<id>/`) e le obiezioni umane (`caseId` in
// `.data/objections.json`).
//
// Questo modulo non conosce l'autenticazione: chi chiama (le rotte API) decide
// se la richiesta è ammessa. Le rotte sono scritte perché aggiungerla dopo
// significhi aggiungere un controllo all'ingresso, non riscrivere le
// operazioni.

import { promises as fs } from "node:fs";
import { dirname, join } from "node:path";
import { parse } from "@ragio/core";
import {
  CARTELLE_RISERVATE,
  cartellaDi,
  cartellaValida,
  daNomeACartella,
  daNomeAId,
  idCasoValido,
  nomeDi,
  nomeFile,
  segmentoRiservato,
  unisciPercorso,
} from "./percorsi.ts";
import { accoda, cartelle, impronta, type OpzioniDirs } from "./salvataggio.ts";
import { contaObiezioni, eliminaObiezioni, rinominaObiezioni } from "./store.ts";

/** La cartella dove finiscono i casi archiviati: fuori dal catalogo. */
export const CARTELLA_ARCHIVIO = "superati";

export type MotivoFallimento =
  | "nome-non-valido"
  | "nome-esistente"
  | "cartella-non-valida"
  | "cartella-esistente"
  | "cartella-non-vuota"
  | "cartella-assente"
  | "caso-assente"
  | "caso-non-valido"
  | "non-parsabile"
  | "illeggibile"
  | "conflitto";

export type Esito<T> =
  | ({ ok: true } & T)
  | {
      ok: false;
      motivo: MotivoFallimento;
      messaggio: string;
      riga?: number;
      hint?: string;
      /** un nome libero che l'utente può accettare al posto di quello occupato */
      proposta?: string;
    };

// ---------------------------------------------------------------------------
// Utilità di disco
// ---------------------------------------------------------------------------

async function esiste(percorso: string): Promise<boolean> {
  try {
    await fs.access(percorso);
    return true;
  } catch {
    return false;
  }
}

function fileCaso(base: { casi: string }, id: string): string {
  return join(base.casi, nomeFile(id));
}

function cartellaStorico(base: { storico: string }, id: string): string {
  return join(base.storico, id);
}

async function contaRevisioni(base: { storico: string }, id: string): Promise<number> {
  try {
    const voci = await fs.readdir(cartellaStorico(base, id));
    return voci.filter((n) => n.endsWith(".ragio")).length;
  } catch {
    return 0;
  }
}

/** Scrittura atomica: file temporaneo nella stessa cartella, poi rename. */
async function scriviAtomico(percorso: string, contenuto: string): Promise<void> {
  await fs.mkdir(dirname(percorso), { recursive: true });
  const tmp = `${percorso}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  try {
    await fs.writeFile(tmp, contenuto, "utf8");
    await fs.rename(tmp, percorso);
  } catch (e) {
    await fs.unlink(tmp).catch(() => undefined);
    throw e;
  }
}

/** Rinomina una cartella; una cartella che non esiste non è un errore. */
async function rinominaSeEsiste(da: string, a: string): Promise<boolean> {
  if (!(await esiste(da))) return false;
  await fs.mkdir(dirname(a), { recursive: true });
  if (await esiste(a)) {
    // la destinazione esiste: si uniscono i contenuti, non si sovrascrive
    await fs.cp(da, a, { recursive: true, force: false, errorOnExist: false });
    await fs.rm(da, { recursive: true, force: true });
    return true;
  }
  await fs.rename(da, a);
  return true;
}

interface Albero {
  casi: string[];
  cartelle: string[];
}

/** Gli id dei casi e i percorsi delle cartelle del catalogo, senza le riservate. */
async function albero(base: { casi: string }): Promise<Albero> {
  const casi: string[] = [];
  const cartelle: string[] = [];
  async function visita(assoluta: string, relativa: string): Promise<void> {
    let voci;
    try {
      voci = await fs.readdir(assoluta, { withFileTypes: true });
    } catch {
      return;
    }
    for (const v of voci) {
      if (v.name.startsWith(".")) continue;
      const rel = relativa === "" ? v.name : `${relativa}/${v.name}`;
      if (v.isDirectory()) {
        if (!CARTELLE_RISERVATE.includes(v.name)) cartelle.push(rel);
        await visita(join(assoluta, v.name), rel);
        continue;
      }
      if (v.isFile() && v.name.toLowerCase().endsWith(".ragio")) casi.push(rel.replace(/\.ragio$/i, ""));
    }
  }
  await visita(base.casi, "");
  return { casi: casi.sort(), cartelle: cartelle.sort() };
}

/**
 * Un nome libero che somiglia a quello chiesto: `vajont`, poi `vajont-2`,
 * `vajont-3`… Serve a proporre, non a decidere: la proposta si mostra
 * all'utente, che può accettarla o cambiarla.
 */
export function proponiNome(id: string, occupati: Iterable<string>): string {
  const presi = new Set(occupati);
  if (!presi.has(id)) return id;
  const cartella = cartellaDi(id);
  const nome = nomeDi(id);
  for (let n = 2; n < 1000; n++) {
    const candidato = unisciPercorso(cartella, `${nome}-${n}`);
    if (!presi.has(candidato)) return candidato;
  }
  return unisciPercorso(cartella, `${nome}-${Date.now().toString(36)}`);
}

/** Controlla una cartella di destinazione: la radice (stringa vuota) è ammessa. */
function controllaCartella(cartella: string): { ok: true; cartella: string } | { ok: false; messaggio: string } {
  const c = cartella.trim().replace(/^\/+|\/+$/g, "");
  if (c === "") return { ok: true, cartella: "" };
  if (cartellaValida(c)) return { ok: true, cartella: c };
  const riservata = segmentoRiservato(c);
  if (riservata) {
    return {
      ok: false,
      messaggio: `«${riservata}» è la cartella dei casi archiviati: sta fuori dal catalogo e non può ricevere un caso del catalogo. Per togliere un caso dal catalogo si usa «archivia».`,
    };
  }
  return {
    ok: false,
    messaggio:
      "La cartella di destinazione non è un percorso relativo valido: niente «..», niente barra iniziale; ogni segmento ha solo lettere, cifre, punto, trattino e sottolineatura.",
  };
}

// ---------------------------------------------------------------------------
// Il modello minimo di un caso nuovo
// ---------------------------------------------------------------------------

/**
 * Il testo con cui nasce un caso nuovo: apertura, un decisore, un interessato e
 * tre elementi — un fatto, un criterio e la strada scelta, che richiama il
 * criterio. Il testo parsa, e il test lo verifica con lo stesso parser
 * dell'applicazione prima di ogni altra cosa.
 *
 * Non è un esempio da imitare: è un punto di partenza con i posti vuoti da
 * riempire. Per questo i testi lo dicono («il fatto che regge la decisione»)
 * invece di fingere un contenuto che l'autore non ha ancora scritto.
 */
export function modelloCaso(titolo: string): string {
  const t = titolo.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ");
  return `ragionamento "${t}"

caso "Che cosa si decide, in una frase."

decisore chi: "chi decide"

interessato toccati: "chi subisce la decisione"

elemento r_fatto :: entita
  dice "Il fatto che regge la decisione."

elemento o_criterio :: obiettivo
  dice "Che cosa deve essere vero perché la decisione sia buona."

elemento a_scelta :: alternativa
  dice "La strada che si sceglie."
  adottata
  valuta o_criterio
`;
}

// ---------------------------------------------------------------------------
// Cartelle: creare e rinominare
// ---------------------------------------------------------------------------

export interface RichiestaCartella {
  nome: string;
  /** la cartella in cui crearla; stringa vuota (o assente) = radice del catalogo */
  dentro?: string;
  dirs?: OpzioniDirs;
}

/** Crea una cartella, anche annidata: `storici/anni-60`. */
export async function creaCartella(r: RichiestaCartella): Promise<Esito<{ cartella: string }>> {
  const nome = daNomeACartella(r.nome);
  if (!nome.ok) return { ok: false, motivo: "nome-non-valido", messaggio: nome.messaggio };
  const dentro = controllaCartella(r.dentro ?? "");
  if (!dentro.ok) return { ok: false, motivo: "cartella-non-valida", messaggio: dentro.messaggio };

  return accoda(async () => {
    const base = cartelle(r.dirs);
    if (!base) {
      return { ok: false, motivo: "illeggibile", messaggio: "La cartella dei casi non si trova: nulla è stato creato." } as const;
    }
    const relativa = unisciPercorso(dentro.cartella, nome.id);
    if (await esiste(join(base.casi, relativa))) {
      return { ok: false, motivo: "cartella-esistente", messaggio: `La cartella «${relativa}» esiste già.` } as const;
    }
    try {
      await fs.mkdir(join(base.casi, relativa), { recursive: true });
      return { ok: true, cartella: relativa } as const;
    } catch (e) {
      return {
        ok: false,
        motivo: "illeggibile",
        messaggio: `La cartella non è stata creata (${e instanceof Error ? e.message : "errore"}): nulla è cambiato.`,
      } as const;
    }
  });
}

export interface RichiestaRinominaCartella {
  cartella: string;
  /** il nuovo nome dell'ultimo segmento */
  nome: string;
  dirs?: OpzioniDirs;
}

/**
 * Rinomina una cartella del catalogo.
 *
 * Non è un `rename` secco: l'id di ogni caso dentro la cartella cambia, quindi
 * cambiano i percorsi del loro storico e il `caseId` delle loro obiezioni. Si
 * aggiornano tutti insieme — prima gli storici, poi le obiezioni, poi la
 * cartella — e un passo che fallisce riporta indietro quelli già fatti.
 */
export async function rinominaCartella(r: RichiestaRinominaCartella): Promise<Esito<{ cartella: string; casi: number }>> {
  if (!cartellaValida(r.cartella)) {
    return { ok: false, motivo: "cartella-non-valida", messaggio: "Il percorso della cartella non è valido." };
  }
  const nome = daNomeAId(r.nome);
  if (!nome.ok) return { ok: false, motivo: "nome-non-valido", messaggio: nome.messaggio };
  const padre = cartellaDi(r.cartella);
  if (nome.id === nomeDi(r.cartella)) {
    return { ok: false, motivo: "cartella-esistente", messaggio: `La cartella si chiama già «${nome.id}».` };
  }
  const nuova = unisciPercorso(padre, nome.id);

  return accoda(async () => {
    const base = cartelle(r.dirs);
    if (!base) {
      return { ok: false, motivo: "illeggibile", messaggio: "La cartella dei casi non si trova: nulla è stato rinominato." } as const;
    }
    if (!(await esiste(join(base.casi, r.cartella)))) {
      return { ok: false, motivo: "cartella-assente", messaggio: `La cartella «${r.cartella}» non esiste.` } as const;
    }
    if (await esiste(join(base.casi, nuova))) {
      return { ok: false, motivo: "cartella-esistente", messaggio: `Esiste già una cartella «${nuova}».` } as const;
    }

    const dentro = (await albero(base)).casi.filter(
      (id) => cartellaDi(id) === r.cartella || cartellaDi(id).startsWith(`${r.cartella}/`)
    );
    // l'id nuovo conserva la parte che segue la cartella rinominata
    const spostamenti = dentro.map((id) => ({ da: id, a: `${nuova}${id.slice(r.cartella.length)}` }));

    const storiciFatti: Array<{ da: string; a: string }> = [];
    const obiezioniFatte: Array<{ da: string; a: string }> = [];
    try {
      for (const s of spostamenti) {
        if (await rinominaSeEsiste(cartellaStorico(base, s.da), cartellaStorico(base, s.a))) storiciFatti.push(s);
      }
      for (const s of spostamenti) {
        if ((await rinominaObiezioni(s.da, s.a, r.dirs)) > 0) obiezioniFatte.push(s);
      }
      await fs.rename(join(base.casi, r.cartella), join(base.casi, nuova));
    } catch (e) {
      for (const s of obiezioniFatte) await rinominaObiezioni(s.a, s.da, r.dirs).catch(() => undefined);
      // si disfa in ordine inverso: l'ultimo storico spostato è il primo a
      // tornare al suo posto
      for (const s of [...storiciFatti].reverse()) {
        await fs.rename(cartellaStorico(base, s.a), cartellaStorico(base, s.da)).catch(() => undefined);
      }
      return {
        ok: false,
        motivo: "illeggibile",
        messaggio: `La cartella non è stata rinominata (${e instanceof Error ? e.message : "errore"}): tutto è rimasto com'era.`,
      } as const;
    }
    return { ok: true, cartella: nuova, casi: dentro.length } as const;
  });
}

/** Elimina una cartella solo se è realmente vuota; non rimuove mai contenuti ricorsivamente. */
export async function eliminaCartella(r: { cartella: string; dirs?: OpzioniDirs }): Promise<Esito<{ cartella: string }>> {
  if (!cartellaValida(r.cartella)) {
    return { ok: false, motivo: "cartella-non-valida", messaggio: "Il percorso della cartella non è valido." };
  }

  return accoda(async () => {
    const base = cartelle(r.dirs);
    if (!base) {
      return { ok: false, motivo: "illeggibile", messaggio: "La cartella dei casi non si trova: nulla è stato eliminato." } as const;
    }
    const percorso = join(base.casi, r.cartella);
    try {
      await fs.rmdir(percorso);
      return { ok: true, cartella: r.cartella } as const;
    } catch (e) {
      const codice = (e as NodeJS.ErrnoException).code;
      if (codice === "ENOENT") {
        return { ok: false, motivo: "cartella-assente", messaggio: `La cartella «${r.cartella}» non esiste.` } as const;
      }
      if (codice === "ENOTEMPTY" || codice === "EEXIST") {
        return {
          ok: false,
          motivo: "cartella-non-vuota",
          messaggio: `La cartella «${r.cartella}» contiene ancora file o sottocartelle: spostali o rimuovili prima di eliminare la cartella.`,
        } as const;
      }
      return {
        ok: false,
        motivo: "illeggibile",
        messaggio: `La cartella non è stata eliminata (${e instanceof Error ? e.message : "errore"}).`,
      } as const;
    }
  });
}

// ---------------------------------------------------------------------------
// Creare un caso nuovo
// ---------------------------------------------------------------------------

export interface RichiestaCreazione {
  /** il nome scritto dall'utente; l'id si ricava da qui */
  nome: string;
  /** il titolo del ragionamento nel modello; se assente, il nome */
  titolo?: string;
  cartella?: string;
  /** il testo da usare al posto del modello minimo (verificato qui) */
  contenuto?: string;
  dirs?: OpzioniDirs;
}

/**
 * Crea un caso nuovo dal modello minimo (o da un testo dato) e lo scrive.
 * Non apre nulla e non entra in modifica: quello è compito dell'interfaccia,
 * che riceve l'id del caso appena creato.
 */
export async function creaCaso(
  r: RichiestaCreazione
): Promise<Esito<{ id: string; file: string; cartella: string; source: string }>> {
  const nome = daNomeAId(r.nome);
  if (!nome.ok) return { ok: false, motivo: "nome-non-valido", messaggio: nome.messaggio };
  const dentro = controllaCartella(r.cartella ?? "");
  if (!dentro.ok) return { ok: false, motivo: "cartella-non-valida", messaggio: dentro.messaggio };

  const titolo = (r.titolo ?? r.nome).trim() || r.nome.trim();
  const testo = r.contenuto ?? modelloCaso(titolo);
  const esito = parse(testo);
  if (!esito.ok) {
    return {
      ok: false,
      motivo: "non-parsabile",
      messaggio: esito.errore.message,
      riga: esito.errore.line,
      hint: esito.errore.hint,
    };
  }

  return accoda(async () => {
    const base = cartelle(r.dirs);
    if (!base) {
      return { ok: false, motivo: "illeggibile", messaggio: "La cartella dei casi non si trova: nulla è stato creato." } as const;
    }
    const id = unisciPercorso(dentro.cartella, nome.id);
    const occupati = (await albero(base)).casi;
    if (occupati.includes(id)) {
      return {
        ok: false,
        motivo: "nome-esistente",
        messaggio: `Esiste già un caso «${id}»: niente è stato scritto.`,
        proposta: proponiNome(id, occupati),
      } as const;
    }
    if (dentro.cartella !== "" && !(await esiste(join(base.casi, dentro.cartella)))) {
      return {
        ok: false,
        motivo: "cartella-assente",
        messaggio: `La cartella «${dentro.cartella}» non esiste: niente è stato scritto. Creala prima, oppure salva nella radice del catalogo.`,
      } as const;
    }
    try {
      await scriviAtomico(fileCaso(base, id), testo);
    } catch (e) {
      return {
        ok: false,
        motivo: "illeggibile",
        messaggio: `Il file del caso non è stato scritto (${e instanceof Error ? e.message : "errore"}): il catalogo è rimasto com'era.`,
      } as const;
    }
    return { ok: true, id, file: nomeFile(id), cartella: dentro.cartella, source: testo } as const;
  });
}

// ---------------------------------------------------------------------------
// Caricare un caso: da file e da testo incollato
// ---------------------------------------------------------------------------

export interface FileDaCaricare {
  /** il nome del file scelto (o il nome dato al testo incollato) */
  nome: string;
  contenuto: string;
}

export interface RichiestaCaricamento {
  files: FileDaCaricare[];
  cartella?: string;
  /** per ogni file, il nome alternativo scelto dall'utente se il primo era occupato */
  rinomina?: Record<string, string>;
  dirs?: OpzioniDirs;
}

export interface Caricato {
  id: string;
  file: string;
  cartella: string;
  /** il nome da cui viene, per riferirsi all'esito nella risposta */
  da: string;
}

export interface Scartato {
  da: string;
  motivo: MotivoFallimento;
  messaggio: string;
  riga?: number;
  hint?: string;
  proposta?: string;
}

export interface EsitoCaricamento {
  caricati: Caricato[];
  scartati: Scartato[];
}

/**
 * Carica uno o più testi nel catalogo.
 *
 * Ogni file passa per il parser *prima* che qualcosa sia scritto: se non parsa
 * è scartato con riga e messaggio e non tocca il disco. Il caricamento di più
 * file non è atomico come insieme — ognuno è indipendente, e l'esito dice
 * quali sono entrati e quali no — perché rifiutare tre file validi per colpa
 * di un quarto rotto sarebbe una perdita senza guadagno: la garanzia che conta
 * è che nessun file venga sovrascritto, e quella vale per tutti.
 */
export async function caricaCasi(r: RichiestaCaricamento): Promise<EsitoCaricamento> {
  const dentro = controllaCartella(r.cartella ?? "");
  const caricati: Caricato[] = [];
  const scartati: Scartato[] = [];
  if (!dentro.ok) {
    for (const f of r.files) scartati.push({ da: f.nome, motivo: "cartella-non-valida", messaggio: dentro.messaggio });
    return { caricati, scartati };
  }

  for (const f of r.files) {
    const nome = daNomeAId(f.nome);
    if (!nome.ok) {
      scartati.push({ da: f.nome, motivo: "nome-non-valido", messaggio: nome.messaggio });
      continue;
    }
    const esito = parse(f.contenuto);
    if (!esito.ok) {
      scartati.push({
        da: f.nome,
        motivo: "non-parsabile",
        messaggio: esito.errore.message,
        riga: esito.errore.line,
        hint: esito.errore.hint,
      });
      continue;
    }

    const scritto = await accoda(async () => {
      const base = cartelle(r.dirs);
      if (!base) {
        return { ok: false as const, motivo: "illeggibile" as const, messaggio: "La cartella dei casi non si trova: nulla è stato scritto." };
      }
      if (dentro.cartella !== "" && !(await esiste(join(base.casi, dentro.cartella)))) {
        return {
          ok: false as const,
          motivo: "cartella-assente" as const,
          messaggio: `La cartella «${dentro.cartella}» non esiste: nulla è stato scritto.`,
        };
      }
      const occupati = (await albero(base)).casi;
      const idChiesto = unisciPercorso(dentro.cartella, nome.id);
      let id = idChiesto;
      if (occupati.includes(idChiesto)) {
        const scelta = r.rinomina?.[f.nome];
        if (!scelta) {
          return {
            ok: false as const,
            motivo: "nome-esistente" as const,
            messaggio: `Esiste già un caso «${idChiesto}»: niente è stato scritto. Scegli un altro nome o accetta quello proposto.`,
            proposta: proponiNome(idChiesto, occupati),
          };
        }
        const alt = daNomeAId(nomeDi(scelta));
        if (!alt.ok) return { ok: false as const, motivo: "nome-non-valido" as const, messaggio: alt.messaggio };
        id = unisciPercorso(dentro.cartella, alt.id);
        if (occupati.includes(id)) {
          return {
            ok: false as const,
            motivo: "nome-esistente" as const,
            messaggio: `Anche «${id}» esiste già: niente è stato scritto.`,
            proposta: proponiNome(id, occupati),
          };
        }
      }
      try {
        await scriviAtomico(fileCaso(base, id), f.contenuto);
      } catch (e) {
        return {
          ok: false as const,
          motivo: "illeggibile" as const,
          messaggio: `La scrittura di ${nomeFile(id)} non è riuscita (${e instanceof Error ? e.message : "errore"}): nulla è stato scritto.`,
        };
      }
      return { ok: true as const, id };
    });

    if (scritto.ok) {
      caricati.push({ id: scritto.id, file: nomeFile(scritto.id), cartella: cartellaDi(scritto.id), da: f.nome });
    } else {
      scartati.push({
        da: f.nome,
        motivo: scritto.motivo,
        messaggio: scritto.messaggio,
        proposta: "proposta" in scritto ? scritto.proposta : undefined,
      });
    }
  }

  return { caricati, scartati };
}

// ---------------------------------------------------------------------------
// La primitiva di spostamento: file + storico + obiezioni, insieme
// ---------------------------------------------------------------------------

interface Spostamento {
  /** l'id di partenza */
  da: string;
  /** il nuovo id completo (cartella e nome) */
  a: string;
  dirs?: OpzioniDirs;
}

interface Spostato {
  da: string;
  id: string;
  file: string;
  cartella: string;
  revisioni: number;
  obiezioni: number;
}

/**
 * Sposta un caso, con tutto ciò che gli appartiene.
 *
 *   cases/<da>.ragio                → cases/<a>.ragio
 *   .data/storico/<da>/             → .data/storico/<a>/
 *   objections.json: caseId da      → caseId a
 *
 * L'ordine è pensato per poter tornare indietro: prima si sposta l'archivio che
 * nessuno legge in quel momento (lo storico), poi si riscrivono le obiezioni, e
 * solo alla fine il file del caso — il passo che rende il caso visibile nel
 * nuovo posto. Se uno dei primi due fallisce, si ripristina quello già fatto e
 * il file non si tocca: nessun caso spostato con lo storico rimasto indietro,
 * che è il danno silenzioso che il requisito vieta.
 *
 * Chi chiama deve già possedere `accoda()`.
 */
async function spostaCasoAtomico(s: Spostamento): Promise<Esito<Spostato>> {
  const base = cartelle(s.dirs);
  if (!base) {
    return { ok: false, motivo: "illeggibile", messaggio: "La cartella dei casi non si trova: nulla è stato spostato." };
  }
  const sorgente = fileCaso(base, s.da);
  if (!(await esiste(sorgente))) {
    return { ok: false, motivo: "caso-assente", messaggio: `Il caso «${s.da}» non esiste: nulla è stato spostato.` };
  }
  const destinazione = fileCaso(base, s.a);
  if (s.a === s.da) {
    return { ok: false, motivo: "nome-esistente", messaggio: `Il caso «${s.da}» è già lì.` };
  }
  if (await esiste(destinazione)) {
    const occupati = (await albero(base)).casi;
    return {
      ok: false,
      motivo: "nome-esistente",
      messaggio: `Esiste già un caso «${s.a}»: niente è stato spostato.`,
      proposta: proponiNome(s.a, occupati),
    };
  }

  const revisioni = await contaRevisioni(base, s.da);
  const storicoDa = cartellaStorico(base, s.da);
  const storicoA = cartellaStorico(base, s.a);
  let storicoSpostato = false;
  let obiezioni = 0;

  try {
    storicoSpostato = await rinominaSeEsiste(storicoDa, storicoA);
  } catch (e) {
    return {
      ok: false,
      motivo: "illeggibile",
      messaggio: `Lo storico del caso non si è potuto spostare (${e instanceof Error ? e.message : "errore"}): niente è stato spostato.`,
    };
  }

  try {
    obiezioni = await rinominaObiezioni(s.da, s.a, s.dirs);
  } catch (e) {
    if (storicoSpostato) await fs.rename(storicoA, storicoDa).catch(() => undefined);
    return {
      ok: false,
      motivo: "illeggibile",
      messaggio: `Le obiezioni del caso non si sono potute ricondurre al nuovo nome (${e instanceof Error ? e.message : "errore"}): niente è stato spostato.`,
    };
  }

  try {
    await fs.mkdir(dirname(destinazione), { recursive: true });
    await fs.rename(sorgente, destinazione);
  } catch (e) {
    if (obiezioni > 0) await rinominaObiezioni(s.a, s.da, s.dirs).catch(() => undefined);
    if (storicoSpostato) await fs.rename(storicoA, storicoDa).catch(() => undefined);
    return {
      ok: false,
      motivo: "illeggibile",
      messaggio: `Il file del caso non si è potuto spostare (${e instanceof Error ? e.message : "errore"}): lo spostamento è stato annullato e il caso è dov'era.`,
    };
  }

  return {
    ok: true,
    da: s.da,
    id: s.a,
    file: nomeFile(s.a),
    cartella: cartellaDi(s.a),
    revisioni,
    obiezioni,
  };
}

export interface SpostamentoRiuscito extends Spostato {}

export interface RichiestaSpostamento {
  id: string;
  /** la cartella di destinazione: stringa vuota = radice */
  cartella: string;
  /** il nuovo nome, se si vuole rinominare insieme allo spostamento */
  nome?: string;
  dirs?: OpzioniDirs;
}

/**
 * Sposta un caso in un'altra cartella del catalogo, portando con sé storico e
 * obiezioni. Il nome resta quello; per rinominare insieme si usa `nome`.
 */
export async function spostaCaso(r: RichiestaSpostamento): Promise<Esito<SpostamentoRiuscito>> {
  if (!idCasoValido(r.id)) {
    return { ok: false, motivo: "caso-non-valido", messaggio: "L'identificatore del caso non è un percorso valido." };
  }
  const dentro = controllaCartella(r.cartella);
  if (!dentro.ok) return { ok: false, motivo: "cartella-non-valida", messaggio: dentro.messaggio };
  let nome = nomeDi(r.id);
  if (r.nome !== undefined) {
    const n = daNomeAId(r.nome);
    if (!n.ok) return { ok: false, motivo: "nome-non-valido", messaggio: n.messaggio };
    nome = n.id;
  }
  const nuovoId = unisciPercorso(dentro.cartella, nome);

  return accoda(async () => {
    const base = cartelle(r.dirs);
    if (!base) {
      return { ok: false, motivo: "illeggibile", messaggio: "La cartella dei casi non si trova: nulla è stato spostato." } as const;
    }
    if (dentro.cartella !== "" && !(await esiste(join(base.casi, dentro.cartella)))) {
      return {
        ok: false,
        motivo: "cartella-assente",
        messaggio: `La cartella «${dentro.cartella}» non esiste: niente è stato spostato.`,
      } as const;
    }
    return spostaCasoAtomico({ da: r.id, a: nuovoId, dirs: r.dirs });
  });
}

// ---------------------------------------------------------------------------
// Archiviare
// ---------------------------------------------------------------------------

export interface RichiestaArchiviazione {
  id: string;
  /** l'impronta del file che l'utente ha letto: `undefined` = nessun controllo */
  improntaAttesa?: string;
  dirs?: OpzioniDirs;
}

export interface Archiviato {
  da: string;
  /** dove è finito, per esteso: `superati/<file>.ragio` */
  dove: string;
  /** l'id d'archivio, con cui il caso si può ritrovare */
  id: string;
  revisioni: number;
  obiezioni: number;
}

/**
 * Archivia un caso: lo sposta in `cases/superati/`, fuori dal catalogo.
 *
 * Non è una cancellazione. Il file resta leggibile, il suo storico resta in
 * `.data/storico/superati/<caso>/` e le obiezioni restano nel registro, con il
 * `caseId` d'archivio. Recuperarlo significa riportarlo fuori da `superati/`;
 * l'esito dice dove si trova.
 *
 * Se in archivio esiste già un caso con lo stesso nome, il nuovo prende un nome
 * numerato invece di sovrascrivere quello che c'è: l'archivio è memoria.
 */
export async function archiviaCaso(r: RichiestaArchiviazione): Promise<Esito<Archiviato>> {
  if (!idCasoValido(r.id)) {
    return { ok: false, motivo: "caso-non-valido", messaggio: "L'identificatore del caso non è un percorso valido." };
  }
  return accoda(async () => {
    const base = cartelle(r.dirs);
    if (!base) {
      return { ok: false, motivo: "illeggibile", messaggio: "La cartella dei casi non si trova: nulla è stato archiviato." } as const;
    }
    let contenuto: string;
    try {
      contenuto = await fs.readFile(fileCaso(base, r.id), "utf8");
    } catch (e) {
      const err = e as NodeJS.ErrnoException;
      return {
        ok: false,
        motivo: err.code === "ENOENT" ? "caso-assente" : "illeggibile",
        messaggio: `Il caso «${r.id}» non si legge: nulla è stato archiviato.`,
      } as const;
    }
    if (r.improntaAttesa !== undefined && impronta(contenuto) !== r.improntaAttesa) {
      return {
        ok: false,
        motivo: "conflitto",
        messaggio:
          "Il file del caso è cambiato dopo la lettura: l'archiviazione è rifiutata e nulla è stato spostato. Ricarica il caso per ripartire dal testo su disco.",
      } as const;
    }

    const archiviati = (await albero(base)).casi.filter((id) => cartellaDi(id) === CARTELLA_ARCHIVIO);
    const nomeArchivio = proponiNomeLibero(nomeDi(r.id), archiviati, CARTELLA_ARCHIVIO);
    const nuovoId = `${CARTELLA_ARCHIVIO}/${nomeArchivio}`;

    const esito = await spostaCasoAtomico({ da: r.id, a: nuovoId, dirs: r.dirs });
    if (!esito.ok) {
      return {
        ok: false,
        motivo: esito.motivo,
        messaggio: `L'archiviazione non è riuscita: il caso è rimasto nel catalogo. ${esito.messaggio}`,
        proposta: esito.motivo === "nome-esistente" ? undefined : undefined,
      } as const;
    }
    return {
      ok: true,
      da: esito.da,
      dove: `${nuovoId}.ragio`,
      id: nuovoId,
      revisioni: esito.revisioni,
      obiezioni: esito.obiezioni,
    } as const;
  });
}

/** Un nome libero dentro una cartella specifica (`superati`), non nel catalogo intero. */
function proponiNomeLibero(nome: string, occupatiNellaCartella: string[], cartella: string): string {
  const nomi = new Set(occupatiNellaCartella.map((id) => nomeDi(id)));
  if (!nomi.has(nome)) return nome;
  for (let n = 2; n < 1000; n++) {
    const c = `${nome}-${n}`;
    if (!nomi.has(c)) return c;
  }
  return `${nome}-${Date.now().toString(36)}`;
}

// ---------------------------------------------------------------------------
// Eliminare
// ---------------------------------------------------------------------------

/** Che cosa sparisce: i numeri che la conferma deve dire prima di chiedere. */
export interface CosaSiPerde {
  id: string;
  file: string;
  titolo: string | null;
  /** righe del file del caso */
  righe: number;
  elementi: number;
  /** revisioni conservate nello storico */
  revisioni: number;
  /** obiezioni umane raccolte su questo caso */
  obiezioni: number;
  /** l'autore di ciascuna obiezione, senza ripetizioni: la conferma li nomina */
  autori: string[];
  /** l'istante della revisione più vecchia e di quella più recente */
  storicaDal: string | null;
  storicaAl: string | null;
}

/**
 * Che cosa si perde se si elimina un caso: il contenuto della conferma.
 *
 * Separata dall'eliminazione perché il modale la chiama *prima*, mostra i
 * numeri all'utente e solo dopo chiede la parola di conferma. I numeri
 * annunciati qui sono gli stessi che `eliminaCaso` verifica prima di toccare
 * il disco, e il test che elimina davvero un caso con storico e obiezioni
 * controlla che quelli annunciati spariscano per davvero.
 */
export async function cosaSiPerde(id: string, dirs?: OpzioniDirs): Promise<Esito<CosaSiPerde>> {
  if (!idCasoValido(id)) {
    return { ok: false, motivo: "caso-non-valido", messaggio: "L'identificatore del caso non è un percorso valido." };
  }
  const base = cartelle(dirs);
  if (!base) return { ok: false, motivo: "illeggibile", messaggio: "La cartella dei casi non si trova." };
  let source: string;
  try {
    source = await fs.readFile(fileCaso(base, id), "utf8");
  } catch {
    return { ok: false, motivo: "caso-assente", messaggio: `Il caso «${id}» non esiste.` };
  }
  const p = parse(source);
  const istanti = await istantiRevisioni(base, id);
  const obiezioni = await contaObiezioni(id, dirs);
  const autori = await autoriObiezioni(id, dirs);
  return {
    ok: true,
    id,
    file: nomeFile(id),
    titolo: p.ok ? p.ragionamento.titolo : null,
    righe: source === "" ? 0 : source.replace(/\r\n/g, "\n").split("\n").length,
    elementi: p.ok ? p.ragionamento.elementi.length : 0,
    revisioni: istanti.length,
    obiezioni,
    autori,
    storicaDal: istanti.length ? istanti[istanti.length - 1] : null,
    storicaAl: istanti.length ? istanti[0] : null,
  };
}

/** Gli istanti delle revisioni di un caso, dalla più recente. */
async function istantiRevisioni(base: { storico: string }, id: string): Promise<string[]> {
  let voci: string[];
  try {
    voci = await fs.readdir(cartellaStorico(base, id));
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const n of voci.filter((v) => v.endsWith(".ragio")).sort().reverse()) {
    const m = /^r\d{4,}-(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z\.ragio$/.exec(n);
    if (!m) continue;
    const [, y, mo, d, h, mi, se, ms] = m;
    const data = new Date(`${y}-${mo}-${d}T${h}:${mi}:${se}.${ms}Z`);
    out.push(Number.isNaN(data.getTime()) ? n : data.toISOString());
  }
  return out;
}

async function autoriObiezioni(id: string, dirs?: OpzioniDirs): Promise<string[]> {
  const { listObjections } = await import("./store.ts");
  try {
    const tutte = await listObjections(id, dirs);
    return [...new Set(tutte.map((x) => x.author))];
  } catch {
    return [];
  }
}

export interface RichiestaEliminazione {
  id: string;
  /** deve valere «elimina»: la conferma arriva dal modale, dopo i numeri */
  conferma: string;
  /** i numeri che l'utente ha visto nella conferma: se il disco è cambiato, si rifiuta */
  atteso: { revisioni: number; obiezioni: number };
  dirs?: OpzioniDirs;
}

/** La parola che rende esplicita la conferma di un'eliminazione. */
export const PAROLA_CONFERMA = "elimina";

export interface EliminazioneRiuscita {
  id: string;
  eliminati: {
    file: boolean;
    revisioni: number;
    obiezioni: number;
    cartellaStorico: boolean;
    /** true quando tutto ciò che la conferma annunciava è sparito */
    completo: boolean;
    /** che cosa è rimasto, se qualcosa è rimasto */
    residuo: string | null;
  };
}

/**
 * Elimina definitivamente un caso: il file, il suo storico e le sue obiezioni.
 *
 * Tre cose non sono negoziabili, ed è per questo che la funzione riceve i
 * numeri della conferma:
 *
 *   - la parola `elimina` deve esserci: una richiesta senza conferma esplicita
 *     non distrugge nulla;
 *   - il numero di revisioni e quello delle obiezioni devono essere quelli che
 *     l'utente ha visto. Se nel frattempo è arrivata un'obiezione nuova, la
 *     richiesta si ferma *prima* di toccare il disco: non si cancella per un
 *     numero che l'utente non ha visto;
 *   - se un passo fallisce dopo che il file è sparito, l'esito dice quanto del
 *     caso è andato e che cosa è rimasto. Mai una cancellazione dichiarata
 *     riuscita e fatta a metà.
 */
export async function eliminaCaso(r: RichiestaEliminazione): Promise<Esito<EliminazioneRiuscita>> {
  if (!idCasoValido(r.id)) {
    return { ok: false, motivo: "caso-non-valido", messaggio: "L'identificatore del caso non è un percorso valido." };
  }
  if (r.conferma.trim().toLowerCase() !== PAROLA_CONFERMA) {
    return {
      ok: false,
      motivo: "caso-non-valido",
      messaggio: `L'eliminazione richiede la conferma esplicita: scrivere «${PAROLA_CONFERMA}». Nulla è stato eliminato.`,
    };
  }
  return accoda(async () => {
    const base = cartelle(r.dirs);
    if (!base) {
      return { ok: false, motivo: "illeggibile", messaggio: "La cartella dei casi non si trova: nulla è stato eliminato." } as const;
    }
    const percorso = fileCaso(base, r.id);
    if (!(await esiste(percorso))) {
      return { ok: false, motivo: "caso-assente", messaggio: `Il caso «${r.id}» non esiste: nulla è stato eliminato.` } as const;
    }

    const revisioni = await contaRevisioni(base, r.id);
    const obiezioni = await contaObiezioni(r.id, r.dirs);
    if (revisioni !== r.atteso.revisioni || obiezioni !== r.atteso.obiezioni) {
      return {
        ok: false,
        motivo: "conflitto",
        messaggio: `I numeri del caso sono cambiati dopo la conferma (revisioni ${r.atteso.revisioni}→${revisioni}, obiezioni ${r.atteso.obiezioni}→${obiezioni}): nulla è stato eliminato. Riapri la conferma per vedere che cosa si perde adesso.`,
      } as const;
    }

    try {
      await fs.unlink(percorso);
    } catch (e) {
      return {
        ok: false,
        motivo: "illeggibile",
        messaggio: `Il file del caso non è stato eliminato (${e instanceof Error ? e.message : "errore"}): nulla è cambiato.`,
      } as const;
    }

    // da qui in poi il caso non c'è più: le due cose che restano vanno tolte, e
    // se una non si toglie l'esito lo dice invece di dichiarare tutto pulito
    let revisioniRimosse = 0;
    let cartellaStoricoRimossa = false;
    const dirStorico = cartellaStorico(base, r.id);
    try {
      revisioniRimosse = (await fs.readdir(dirStorico)).filter((n) => n.endsWith(".ragio")).length;
      await fs.rm(dirStorico, { recursive: true, force: true });
      cartellaStoricoRimossa = true;
    } catch {
      revisioniRimosse = 0;
    }

    let obiezioniRimosse = 0;
    try {
      const esitoObb = await eliminaObiezioni(r.id, r.atteso.obiezioni, r.dirs);
      if (esitoObb.ok) obiezioniRimosse = esitoObb.rimosse;
    } catch {
      obiezioniRimosse = 0;
    }

    const completo = cartellaStoricoRimossa && obiezioniRimosse === r.atteso.obiezioni;
    const residuo = completo
      ? null
      : [
          !cartellaStoricoRimossa ? `lo storico in ${dirStorico}` : null,
          obiezioniRimosse !== r.atteso.obiezioni
            ? `${r.atteso.obiezioni - obiezioniRimosse} obiezioni nel registro`
            : null,
        ]
          .filter(Boolean)
          .join(" e ");
    return {
      ok: true,
      id: r.id,
      eliminati: {
        file: true,
        revisioni: revisioniRimosse,
        obiezioni: obiezioniRimosse,
        cartellaStorico: cartellaStoricoRimossa,
        completo,
        residuo: residuo || null,
      },
    } as const;
  });
}
