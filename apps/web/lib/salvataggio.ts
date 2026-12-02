// Salvataggio dei casi sul disco, con lo storico delle versioni.
//
// Un caso è un file `.ragio` in `cases/`. Il tool in modalità modifica lavora su
// una bozza in memoria; qui la bozza diventa testo su disco, con tre regole che
// non si possono saltare:
//
//   1. si scrive solo testo che parsa (il parser è lo stesso della lettura);
//   2. si scrive solo se il file su disco è ancora quello che il tool aveva
//      letto — confronto di impronta sha256 del contenuto — così due finestre
//      aperte non si cancellano il lavoro a vicenda;
//   3. prima di ogni sovrascrittura, il contenuto che si sta per sostituire
//      viene copiato nello storico, e la scrittura del caso è atomica
//      (file temporaneo + rename), accodata alle altre.
//
// Lo storico vive in `.data/storico/<caso>/`, una cartella per caso, un file per
// revisione: `r0001-2026-11-30T17-20-00-000Z.ragio`. `<caso>` è l'id del caso:
// il suo percorso relativo alla cartella dei casi, senza estensione, quindi un
// caso in `cases/decisioni/infrastrutture/vajont.ragio` ha lo storico in
// `.data/storico/decisioni/infrastrutture/vajont/`. Un caso che si sposta porta con sé questa
// cartella (vedi `lib/casi.ts`), e due casi con lo stesso nome in cartelle
// diverse non si contendono lo storico. Il nome porta la sequenza
// e il momento UTC del salvataggio; il contenuto del file è la versione
// integrale, senza intestazioni, così si può confrontare e ripristinare senza
// toccarla. Il catalogo legge solo i file direttamente in `cases/`, quindi lo
// storico non vi compare per costruzione.
//
// Questo modulo non conosce l'autenticazione: chi chiama (le rotte API) decide
// se la richiesta è ammessa. Aggiungerla dopo non richiede di toccare questa
// logica di scrittura.

import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parse } from "@ragio/core";
import { idCasoValido, nomeFile } from "./percorsi.ts";

/** Dove stanno i casi, lo storico e il registro delle obiezioni; i test li passano espliciti. */
export interface OpzioniDirs {
  casi?: string;
  storico?: string;
  /** la cartella `.data`: contiene `storico/` e `objections.json` */
  data?: string;
}

export interface Revisione {
  /** identificatore stabile, ricavato dal nome del file */
  id: string;
  /** il caso a cui appartiene la revisione */
  caso: string;
  /** momento del salvataggio, ISO 8601 in UTC */
  at: string;
  /** nome del file nello storico */
  file: string;
  righe: number;
  caratteri: number;
  elementi: number;
  /** se la versione conservata parsa (una revisione di un caso rotto è possibile) */
  parsabile: boolean;
}

export type EsitoSalvataggio =
  | {
      ok: true;
      stato: "scritto";
      impronta: string;
      righe: number;
      /** la versione precedente, ora nello storico */
      revisione: Revisione;
      /** quante revisioni ha il caso dopo il salvataggio */
      revisioni: number;
    }
  | { ok: true; stato: "nessuna-modifica"; impronta: string; righe: number }
  | {
      ok: false;
      motivo: "caso-non-valido" | "caso-assente" | "conflitto" | "non-parsabile" | "illeggibile";
      messaggio: string;
      riga?: number;
      hint?: string;
      testoRiga?: string;
      /** impronta del file com'è adesso: serve all'utente per capire che è cambiato */
      improntaAttuale?: string;
    };

/** L'impronta di un testo: sha256 esadecimale, con il prefisso dell'algoritmo. */
export function impronta(testo: string): string {
  return `sha256:${createHash("sha256").update(testo, "utf8").digest("hex")}`;
}

/**
 * Un id di caso valido è un percorso relativo dentro la cartella dei casi:
 * segmenti che sono nomi di file, nessun `..`, nessuna radice assoluta. La
 * regola sta in `lib/percorsi.ts`, dove è spiegata insieme alla scelta di
 * usare il percorso come identità del caso.
 */
export function idValido(id: string): boolean {
  return idCasoValido(id);
}

/** Un id di revisione valido: la forma generata qui sotto, niente percorsi. */
export function revisioneIdValida(id: string): boolean {
  return /^r\d{4,}-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(id);
}

/** Cerca la cartella `cases/` risalendo dal cwd; RAGIO_CASES_DIR ha la precedenza. */
function casiDir(): string | null {
  const esplicito = process.env.RAGIO_CASES_DIR;
  if (esplicito && existsSync(esplicito)) return resolve(/*turbopackIgnore: true*/ esplicito);
  let dir = resolve(/*turbopackIgnore: true*/ process.cwd());
  for (let i = 0; i < 6; i++) {
    const candidato = join(dir, "cases");
    if (existsSync(candidato)) return candidato;
    const padre = dirname(dir);
    if (padre === dir) break;
    dir = padre;
  }
  return null;
}

/**
 * Lo storico sta accanto a `cases/`, in `.data/storico/`: fuori dal catalogo.
 * `data` è la cartella `.data` intera: ci vive anche il registro delle
 * obiezioni, così casi, storico e obiezioni sono spostati insieme.
 */
export function cartelle(o: OpzioniDirs = {}): { casi: string; storico: string; data: string } | null {
  const casi = o.casi ?? casiDir();
  if (!casi) return null;
  const base = resolve(/*turbopackIgnore: true*/ casi);
  const data = o.data !== undefined ? resolve(/*turbopackIgnore: true*/ o.data) : join(dirname(base), ".data");
  const storico = o.storico ?? join(data, "storico");
  return {
    casi: base,
    storico: resolve(/*turbopackIgnore: true*/ storico),
    data: resolve(/*turbopackIgnore: true*/ data),
  };
}

/** La cartella `.data` dell'applicazione: registro delle obiezioni e storico. */
export function dataDir(): string | null {
  const base = cartelle();
  return base ? base.data : null;
}

function cartellaStorico(base: { storico: string }, id: string): string {
  return join(base.storico, id);
}

/** Il nome di una revisione: sequenza a quattro cifre e momento UTC. */
function nomeRevisione(seq: number, at: Date): string {
  const iso = at.toISOString().replace(/[:.]/g, "-"); // 2026-11-30T17-20-00-000Z
  return `r${String(seq).padStart(4, "0")}-${iso}`;
}

function momentoDaNome(nome: string): string | null {
  const m = /^r(\d{4,})-(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/.exec(nome);
  if (!m) return null;
  const [, , y, mo, d, h, mi, s, ms] = m;
  const data = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}.${ms}Z`);
  return Number.isNaN(data.getTime()) ? null : data.toISOString();
}

function sequenzaDaNome(nome: string): number {
  const m = /^r(\d{4,})-/.exec(nome);
  return m ? Number(m[1]) : 0;
}

function contaRighe(testo: string): number {
  return testo === "" ? 0 : testo.replace(/\r\n/g, "\n").split("\n").length;
}

function revisioneDa(caso: string, file: string, testo: string, righe: number, caratteri: number): Revisione {
  const at = momentoDaNome(file.replace(/\.ragio$/, ""));
  const p = parse(testo);
  return {
    id: file.replace(/\.ragio$/, ""),
    caso,
    at: at ?? new Date(0).toISOString(),
    file,
    righe,
    caratteri,
    elementi: p.ok ? p.ragionamento.elementi.length : 0,
    parsabile: p.ok,
  };
}

/** Le revisioni di un caso, dalla più recente. */
export async function listaRevisioni(id: string, o: OpzioniDirs = {}): Promise<Revisione[]> {
  if (!idValido(id)) return [];
  const base = cartelle(o);
  if (!base) return [];
  let voci;
  try {
    voci = await fs.readdir(cartellaStorico(base, id), { withFileTypes: true });
  } catch {
    return [];
  }
  const out: Revisione[] = [];
  for (const v of voci) {
    if (!v.isFile() || !v.name.endsWith(".ragio")) continue;
    const nome = v.name.replace(/\.ragio$/, "");
    if (!revisioneIdValida(nome)) continue;
    try {
      const testo = await fs.readFile(join(cartellaStorico(base, id), v.name), "utf8");
      out.push(revisioneDa(id, v.name, testo, contaRighe(testo), Buffer.byteLength(testo, "utf8")));
    } catch {
      // una revisione illeggibile non deve nascondere le altre
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
}

/** Il testo integrale di una revisione, o null se non esiste. */
export async function testoRevisione(id: string, rev: string, o: OpzioniDirs = {}): Promise<string | null> {
  if (!idValido(id) || !revisioneIdValida(rev)) return null;
  const base = cartelle(o);
  if (!base) return null;
  try {
    return await fs.readFile(join(cartellaStorico(base, id), `${rev}.ragio`), "utf8");
  } catch {
    return null;
  }
}

// Le scritture si accodano: due richieste simultanee non si sovrascrivono e il
// controllo di concorrenza di ognuna vede il file lasciato dalla precedente.
let coda: Promise<unknown> = Promise.resolve();

/**
 * La coda delle scritture. È esportata perché le operazioni sul catalogo
 * (creare, spostare, archiviare, eliminare — `lib/casi.ts`) scrivono gli stessi
 * file e devono accodarsi alle stesse scritture: uno spostamento non può
 * avvenire nel mezzo di un salvataggio.
 */
export function accoda<T>(lavoro: () => Promise<T>): Promise<T> {
  const p = coda.then(lavoro, lavoro);
  // la coda non deve trascinarsi dietro gli errori di un lavoro fallito
  coda = p.catch(() => undefined);
  return p;
}

/** Scrittura atomica: file temporaneo nella stessa cartella, poi rename. */
async function scriviAtomico(percorso: string, contenuto: string): Promise<void> {
  const tmp = `${percorso}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  try {
    await fs.writeFile(tmp, contenuto, "utf8");
    await fs.rename(tmp, percorso);
  } catch (e) {
    await fs.unlink(tmp).catch(() => undefined);
    throw e;
  }
}

/** Copia il contenuto corrente nello storico e restituisce la revisione creata. */
async function conserva(caso: string, dir: string, contenuto: string, seq: number): Promise<Revisione> {
  await fs.mkdir(dir, { recursive: true });
  const at = new Date();
  const nome = nomeRevisione(seq, at);
  await fs.writeFile(join(dir, `${nome}.ragio`), contenuto, "utf8");
  return revisioneDa(caso, `${nome}.ragio`, contenuto, contaRighe(contenuto), Buffer.byteLength(contenuto, "utf8"));
}

export interface RichiestaSalvataggio {
  id: string;
  /** la bozza: il testo che deve finire nel file del caso */
  contenuto: string;
  /** l'impronta del contenuto che il tool aveva letto: la base della scrittura */
  improntaAttesa: string;
  dirs?: OpzioniDirs;
}

/**
 * Scrive la bozza nel file del caso.
 *
 * Vale identico per il salvataggio normale e per il ripristino da una
 * revisione: il ripristino è un salvataggio il cui contenuto viene dallo
 * storico, e la versione corrente finisce nello storico come ogni altra.
 */
export async function salvaCaso(r: RichiestaSalvataggio): Promise<EsitoSalvataggio> {
  if (!idValido(r.id)) {
    return { ok: false, motivo: "caso-non-valido", messaggio: "L'identificatore del caso non è un nome di file valido." };
  }
  return accoda(async () => {
    const base = cartelle(r.dirs);
    if (!base) {
      return { ok: false, motivo: "illeggibile", messaggio: "La cartella dei casi non si trova: nulla è stato scritto." } as const;
    }
    const file = join(base.casi, nomeFile(r.id));
    let corrente: string;
    try {
      corrente = await fs.readFile(file, "utf8");
    } catch (e) {
      const err = e as NodeJS.ErrnoException;
      if (err.code === "ENOENT") {
        return {
          ok: false,
          motivo: "caso-assente",
          messaggio: `Il file ${r.id}.ragio non esiste più nella cartella dei casi: nulla è stato scritto.`,
        } as const;
      }
      return {
        ok: false,
        motivo: "illeggibile",
        messaggio: `Il file ${r.id}.ragio non si legge (${err.message}): nulla è stato scritto.`,
      } as const;
    }

    const improntaAttuale = impronta(corrente);
    if (r.improntaAttesa !== improntaAttuale) {
      return {
        ok: false,
        motivo: "conflitto",
        messaggio: `Il file ${r.id}.ragio è stato modificato altrove dopo la lettura: il salvataggio è rifiutato e nulla è stato scritto. Ricarica il caso per ripartire dal testo su disco.`,
        improntaAttuale,
      } as const;
    }

    const esitoParse = parse(r.contenuto);
    if (!esitoParse.ok) {
      const e = esitoParse.errore;
      return {
        ok: false,
        motivo: "non-parsabile",
        messaggio: e.message,
        riga: e.line,
        hint: e.hint,
        testoRiga: e.lineText,
      } as const;
    }

    if (corrente === r.contenuto) {
      return { ok: true, stato: "nessuna-modifica", impronta: improntaAttuale, righe: contaRighe(r.contenuto) } as const;
    }

    const dir = cartellaStorico(base, r.id);
    let esistenti: string[] = [];
    try {
      esistenti = (await fs.readdir(dir)).filter((n) => n.endsWith(".ragio"));
    } catch {
      esistenti = [];
    }
    const ultimaSeq = esistenti.reduce((m, n) => Math.max(m, sequenzaDaNome(n)), 0);
    // la prima volta che si salva un caso senza storico si conserva comunque la
    // versione di partenza: la revisione 1 è il punto da cui si è partiti
    const revisione = await conserva(r.id, dir, corrente, ultimaSeq + 1);

    try {
      await scriviAtomico(file, r.contenuto);
    } catch (e) {
      return {
        ok: false,
        motivo: "illeggibile",
        messaggio: `La scrittura di ${r.id}.ragio non è riuscita (${e instanceof Error ? e.message : "errore"}), ma la versione precedente è conservata nello storico: nulla è andato perso.`,
      } as const;
    }

    return {
      ok: true,
      stato: "scritto",
      impronta: impronta(r.contenuto),
      righe: contaRighe(r.contenuto),
      revisione,
      revisioni: ultimaSeq + 1,
    } as const;
  });
}
