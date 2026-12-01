// Persistenza delle obiezioni umane.
//
// Le obiezioni sono i dati di ricerca del progetto: vanno conservate, non
// tenute in memoria del browser. Il primo passo di questa versione è un file
// JSON su disco, scritto in modo atomico (file temporaneo + rename), così una
// scrittura interrotta non lascia il registro a metà.
//
// Il registro sta in `<casi>/../.data/objections.json`, cioè accanto alla
// cartella dei casi (`lib/salvataggio.ts` calcola il percorso). Ogni obiezione
// porta il `caseId`, che è l'id del caso: il suo percorso relativo dentro la
// cartella dei casi. Quando un caso si sposta, il suo id cambia e le obiezioni
// si riscrivono con il nuovo id (`rinominaObiezioni`), così la storia di un
// caso non si perde e non finisce attaccata a un caso omonimo in un'altra
// cartella.
//
// Questo modulo non conosce l'autenticazione: chi chiama (le rotte API) decide
// se la richiesta è ammessa.

import { promises as fs } from "node:fs";
import { join } from "node:path";
import { cartelle, type OpzioniDirs } from "./salvataggio.ts";

export interface Objection {
  id: string;
  /** caso su cui è stata scritta: l'id del caso (percorso relativo senza estensione) */
  caseId: string;
  /** autore dichiarato: l'attribuzione è parte del dato */
  author: string;
  /** il passo o la conclusione su cui verte */
  targetId: string;
  /** il codice del reperto a cui l'obiezione reagisce; null se è libera */
  code: string | null;
  /** la motivazione in prosa: il contenuto vero dell'obiezione */
  text: string;
  /** quando è stata registrata (ISO 8601, UTC) */
  createdAt: string;
}

let writeChain: Promise<unknown> = Promise.resolve();

/** Il file del registro, o null se la cartella dei casi non si trova. */
export function objectionsFile(o: OpzioniDirs = {}): string | null {
  const base = cartelle(o);
  return base ? join(base.data, "objections.json") : null;
}

async function readAll(o: OpzioniDirs = {}): Promise<Objection[]> {
  const file = objectionsFile(o);
  if (!file) return [];
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as Objection[];
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    if (err.code === "ENOENT") return [];
    // un registro illeggibile non deve essere sovrascritto in silenzio
    throw new Error(`Il registro delle obiezioni non è leggibile (${file}): ${err.message}`);
  }
}

/** Scrittura atomica del registro intero, accodata alle altre. */
async function scriviTutto(tutte: Objection[], o: OpzioniDirs = {}): Promise<void> {
  const file = objectionsFile(o);
  if (!file) throw new Error("La cartella dei casi non si trova: il registro non si può scrivere.");
  const p = writeChain.then(async () => {
    const base = cartelle(o);
    if (!base) throw new Error("La cartella dei casi non si trova: il registro non si può scrivere.");
    await fs.mkdir(base.data, { recursive: true });
    const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
    try {
      await fs.writeFile(tmp, JSON.stringify(tutte, null, 2), "utf8");
      await fs.rename(tmp, file);
    } catch (e) {
      await fs.unlink(tmp).catch(() => undefined);
      throw e;
    }
  });
  writeChain = p.catch(() => undefined);
  await p;
}

export async function listObjections(caseId?: string, o: OpzioniDirs = {}): Promise<Objection[]> {
  const all = await readAll(o);
  const filtered = caseId ? all.filter((x) => x.caseId === caseId) : all;
  return filtered.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Quante obiezioni porta ciascun caso, in un colpo solo. */
export async function contaObiezioniPerCaso(o: OpzioniDirs = {}): Promise<Map<string, number>> {
  const m = new Map<string, number>();
  for (const x of await readAll(o)) m.set(x.caseId, (m.get(x.caseId) ?? 0) + 1);
  return m;
}

export interface NewObjection {
  caseId: string;
  author: string;
  targetId: string;
  code: string | null;
  text: string;
}

export async function addObjection(input: NewObjection, o: OpzioniDirs = {}): Promise<Objection> {
  const author = input.author.trim();
  const text = input.text.trim();
  if (!author) throw new Error("Un'obiezione deve essere attribuita: manca il nome di chi la scrive.");
  if (author.length > 120) throw new Error("Il nome dell'autore è troppo lungo (massimo 120 caratteri).");
  if (!text) throw new Error("Un'obiezione senza motivazione non è un dato: manca il testo.");
  if (text.length > 4000) throw new Error("La motivazione è troppo lunga (massimo 4000 caratteri).");

  const objection: Objection = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    caseId: input.caseId,
    author,
    targetId: input.targetId,
    code: input.code,
    text,
    createdAt: new Date().toISOString(),
  };

  // le scritture si accodano: due richieste simultanee non si sovrascrivono
  const all = await readAll(o);
  all.push(objection);
  await scriviTutto(all, o);
  return objection;
}

/**
 * Riscrive il `caseId` delle obiezioni di un caso, quando il caso cambia id
 * perché si sposta in un'altra cartella.
 *
 * Restituisce quante obiezioni sono state riscritte. Se il registro non è
 * leggibile l'operazione fallisce: uno spostamento a metà — file spostato,
 * obiezioni rimaste sull'id vecchio — perderebbe il legame in silenzio.
 */
export async function rinominaObiezioni(vecchioId: string, nuovoId: string, o: OpzioniDirs = {}): Promise<number> {
  const file = objectionsFile(o);
  if (!file) throw new Error("La cartella dei casi non si trova.");
  if (!(await esiste(file))) return 0;
  const tutte = await readAll(o);
  let cambiate = 0;
  for (const x of tutte) {
    if (x.caseId !== vecchioId) continue;
    x.caseId = nuovoId;
    cambiate += 1;
  }
  if (cambiate > 0) await scriviTutto(tutte, o);
  return cambiate;
}

/** Quante obiezioni restano su un caso: il numero che il file da eliminare si porterà via. */
export async function contaObiezioni(caseId: string, o: OpzioniDirs = {}): Promise<number> {
  return (await listObjections(caseId, o)).length;
}

/**
 * Toglie dal registro le obiezioni di un caso eliminato.
 *
 * Nel caso normale è chiamata dopo che il file è stato cancellato e con
 * `atteso` = quante obiezioni il caso aveva quando l'utente ha confermato:
 * se nel frattempo ne è arrivata un'altra, la cancellazione delle obiezioni è
 * rifiutata, perché quella nuova non era nella conferma e non si cancella per
 * un numero che l'utente non ha visto. Chi chiama riporta l'esito all'utente.
 */
export async function eliminaObiezioni(
  caseId: string,
  atteso: number,
  o: OpzioniDirs = {}
): Promise<{ ok: true; rimosse: number } | { ok: false; attuali: number }> {
  const file = objectionsFile(o);
  if (!file || !(await esiste(file))) {
    return atteso === 0 ? { ok: true, rimosse: 0 } : { ok: false, attuali: 0 };
  }
  const tutte = await readAll(o);
  const sue = tutte.filter((x) => x.caseId === caseId);
  if (sue.length !== atteso) return { ok: false, attuali: sue.length };
  if (sue.length === 0) return { ok: true, rimosse: 0 };
  await scriviTutto(
    tutte.filter((x) => x.caseId !== caseId),
    o
  );
  return { ok: true, rimosse: sue.length };
}

async function esiste(percorso: string): Promise<boolean> {
  try {
    await fs.access(percorso);
    return true;
  } catch {
    return false;
  }
}
