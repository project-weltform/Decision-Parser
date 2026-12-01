// Le impostazioni dell'applicazione, su disco, accanto agli altri dati.
//
// Oggi c'è una sola impostazione: l'icona scelta per ciascuna delle cinque
// dimensioni. Vive sul server — `.data/impostazioni.json`, accanto alla cartella
// dei casi e allo storico — perché è una scelta dell'apparato visivo del corpus,
// non una preferenza del browser: chi apre il tool da un'altra macchina deve
// vedere le stesse icone. Non c'è niente in localStorage.
//
// Le regole sono le stesse delle altre scritture del tool:
//
//   1. si scrive in modo atomico (file temporaneo + rename), così una scrittura
//      interrotta non lascia il file a metà;
//   2. le scritture si accodano alla stessa coda dei salvataggi e delle
//      obiezioni (`accoda` di `lib/salvataggio.ts`): due cambi quasi simultanei
//      non si sovrascrivono;
//   3. si legge permissivamente: un file che manca vale i default, un valore
//      sconosciuto o corrotto ricade sul default di quella dimensione e lo si
//      può dichiarare (`scarti`), senza mai far cadere la pagina.
//
// Il file porta una versione di schema. Non c'è migrazione da fare oggi — questa
// è la prima forma del file — ma il campo c'è perché una versione futura possa
// riconoscere un file vecchio invece di indovinare.

import { promises as fs } from "node:fs";
import { join } from "node:path";
import { cartelle, accoda, type OpzioniDirs } from "./salvataggio.ts";
import { iconePredefinite, normalizzaIcone, type Icone, type Scarto } from "./icone.ts";

/** La versione dello schema del file. */
export const VERSIONE_IMPOSTAZIONI = 1;

export interface Impostazioni {
  versione: number;
  icone: Icone;
}

export interface ImpostazioniLette {
  impostazioni: Impostazioni;
  /** gli scostamenti trovati nel file, già spiegati in italiano */
  scarti: Scarto[];
  /** il file non si è potuto leggere affatto (diverso da «manca») */
  erroreLettura: string | null;
  /** true se il file non esisteva: i valori sono tutti i default */
  mancante: boolean;
  /** il percorso del file, per dirlo all'utente */
  file: string | null;
}

/** Il file delle impostazioni, o null se la cartella dei casi non si trova. */
export function impostazioniFile(dir?: string): string | null {
  if (dir) return join(dir, "impostazioni.json");
  const base = cartelle();
  return base ? join(base.data, "impostazioni.json") : null;
}

/**
 * Legge le impostazioni dal disco.
 *
 * Non lancia mai: il chiamante deve poter disegnare la pagina anche con il file
 * rovinato. Ogni problema finisce in `scarti` o in `erroreLettura`, e i valori
 * che restano sono sempre completi e legittimi.
 */
export async function leggiImpostazioni(dirs: OpzioniDirs = {}): Promise<ImpostazioniLette> {
  const base = cartelle(dirs);
  const file = base ? join(base.data, "impostazioni.json") : null;
  const predefinite: Impostazioni = { versione: VERSIONE_IMPOSTAZIONI, icone: iconePredefinite() };
  if (!file) {
    return {
      impostazioni: predefinite,
      scarti: [{ dimensione: "", valore: "", motivo: "la cartella dei casi non si trova" }],
      erroreLettura: null,
      mancante: true,
      file: null,
    };
  }

  let raw: string;
  try {
    raw = await fs.readFile(file, "utf8");
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    if (err.code === "ENOENT") {
      return { impostazioni: predefinite, scarti: [], erroreLettura: null, mancante: true, file };
    }
    return {
      impostazioni: predefinite,
      scarti: [],
      erroreLettura: `il file non si legge (${err.message})`,
      mancante: false,
      file,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    return {
      impostazioni: predefinite,
      scarti: [{ dimensione: "", valore: "", motivo: `il file non è JSON valido (${e instanceof Error ? e.message : "errore"})` }],
      erroreLettura: null,
      mancante: false,
      file,
    };
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      impostazioni: predefinite,
      scarti: [{ dimensione: "", valore: "", motivo: "il file non contiene un oggetto di impostazioni" }],
      erroreLettura: null,
      mancante: false,
      file,
    };
  }

  const oggetto = parsed as Record<string, unknown>;
  const versione = typeof oggetto.versione === "number" ? oggetto.versione : VERSIONE_IMPOSTAZIONI;
  const { icone, scarti } = normalizzaIcone(oggetto.icone);
  return {
    impostazioni: { versione, icone },
    scarti,
    erroreLettura: null,
    mancante: false,
    file,
  };
}

/** Le icone da usare: la forma breve di `leggiImpostazioni`. Non lancia mai. */
export async function iconeCorrenti(dirs: OpzioniDirs = {}): Promise<Icone> {
  return (await leggiImpostazioni(dirs)).impostazioni.icone;
}

/**
 * Scrive le icone sul disco, in modo atomico e accodato.
 *
 * Prima normalizza il valore che riceve: un id fuori dal set curato per quella
 * dimensione è un rifiuto, non una scrittura silenziosa del default — chi
 * chiama deve sapere che il suo valore non è stato accettato.
 */
export class IconaNonAmmessa extends Error {
  dimensione: string;
  valore: string;
  constructor(dimensione: string, valore: string) {
    super(`«${valore}» non è fra le icone previste per ${dimensione}.`);
    this.name = "IconaNonAmmessa";
    this.dimensione = dimensione;
    this.valore = valore;
  }
}

export interface ScritturaIcone {
  /** dimensione i cui cambiare l'icona */
  dimensione: string;
  /** l'id dell'icona scelta, preso dal set curato */
  icona: string;
  dirs?: OpzioniDirs;
}

/**
 * Cambia l'icona di una dimensione e riscrive il file.
 *
 * Restituisce le impostazioni complete com'erano dopo la scrittura e gli scarti
 * eventualmente trovati rileggendo (in pratica nessuno: le si è appena
 * normalizzate). Lancia `IconaNonAmmessa` se l'id non appartiene al set della
 * dimensione, e un errore con messaggio in italiano se il file non si scrive.
 */
export async function scriviIcona(input: ScritturaIcone): Promise<{ impostazioni: Impostazioni; scarti: Scarto[] }> {
  const { dimensione, icona } = input;
  return accoda(async () => {
    const base = cartelle(input.dirs);
    if (!base) throw new Error("La cartella dei casi non si trova: le impostazioni non si possono scrivere.");
    const attuali = await leggiImpostazioni(input.dirs);
    const { icone, scarti } = normalizzaIcone({ ...attuali.impostazioni.icone, [dimensione]: icona });
    // se il valore è stato scartato, non lo si scrive: si rifiuta
    const rifiutato = scarti.find((s) => s.dimensione === dimensione);
    if (rifiutato) throw new IconaNonAmmessa(dimensione, icona);

    const daScrivere: Impostazioni = { versione: VERSIONE_IMPOSTAZIONI, icone };
    await fs.mkdir(base.data, { recursive: true });
    const file = join(base.data, "impostazioni.json");
    const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
    try {
      await fs.writeFile(tmp, JSON.stringify(daScrivere, null, 2) + "\n", "utf8");
      await fs.rename(tmp, file);
    } catch (e) {
      await fs.unlink(tmp).catch(() => undefined);
      throw new Error(
        `Le impostazioni non si sono potute scrivere (${e instanceof Error ? e.message : "errore"}).`
      );
    }
    return { impostazioni: daScrivere, scarti };
  });
}

/**
 * Riporta tutte le icone ai default. È il «torna al default» del selettore: una
 * scrittura sola, non cinque, così non resta un file a metà.
 */
export async function ripristinaIcone(dirs: OpzioniDirs = {}): Promise<Impostazioni> {
  return accoda(async () => {
    const base = cartelle(dirs);
    if (!base) throw new Error("La cartella dei casi non si trova: le impostazioni non si possono scrivere.");
    const daScrivere: Impostazioni = { versione: VERSIONE_IMPOSTAZIONI, icone: iconePredefinite() };
    await fs.mkdir(base.data, { recursive: true });
    const file = join(base.data, "impostazioni.json");
    const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
    try {
      await fs.writeFile(tmp, JSON.stringify(daScrivere, null, 2) + "\n", "utf8");
      await fs.rename(tmp, file);
    } catch (e) {
      await fs.unlink(tmp).catch(() => undefined);
      throw new Error(
        `Le impostazioni non si sono potute scrivere (${e instanceof Error ? e.message : "errore"}).`
      );
    }
    return daScrivere;
  });
}
