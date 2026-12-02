// Catalogo dei casi letto a runtime.
//
// I casi non sono incorporati alla build: vivono come file `.ragio` sotto
// `cases/` e questa libreria li legge dal disco a ogni richiesta. Aggiungere un
// caso significa aggiungere un file, senza ricompilare l'applicazione.
//
// Le sottocartelle di `cases/` sono organizzazione fisica: un caso in
// `cases/decisioni/infrastrutture/vajont-1963.ragio` ha l'identificatore
// `decisioni/infrastrutture/vajont-1963`
// (percorso relativo, senza estensione). L'identità dei casi e le regole sui
// nomi stanno in `lib/percorsi.ts`, che spiega perché il percorso e non il solo
// nome del file.
//
// `cases/superati/` resta fuori dal catalogo per costruzione: la lettura
// dell'albero si ferma a qualunque cartella che si chiami così, a qualunque
// livello, e la scrittura (lib/casi.ts) rifiuta di metterci un caso del
// catalogo.
//
// La cartella si cerca risalendo dal cwd (sia `next dev` da apps/web sia
// `next start` dalla radice o dal workspace la trovano), con una variabile
// d'ambiente come override esplicito.

import { promises as fs } from "node:fs";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { analyzePhilosophy, parse, validate, type ParseResult, type Ragionamento } from "@ragio/core";
import { CARTELLE_RISERVATE, idCasoValido, nomeFile } from "./percorsi.ts";

export interface CatalogError {
  line?: number;
  message: string;
  hint?: string;
}

/** Voce del catalogo: quanto basta a mostrarla e sceglierla nell'albero. */
export interface CatalogEntry {
  /** identificatore: percorso relativo senza estensione, es. `decisioni/infrastrutture/vajont-1963` */
  id: string;
  /** percorso relativo con estensione, es. `decisioni/infrastrutture/vajont-1963.ragio` */
  file: string;
  /** la cartella che lo contiene: stringa vuota se sta nella radice del catalogo */
  cartella: string;
  /** il nome del file senza estensione: può ripetersi in cartelle diverse */
  nome: string;
  titolo: string | null;
  profilo?: "filosofia";
  caso: string | null;
  elementi: number;
  relazioni?: number;
  /** elementi stantii secondo il validatore decisionale */
  stantii: number;
  /** reperti del validatore decisionale */
  reperti: number;
  /** lacune strutturali rilevate nel grafo filosofico */
  rilieviStrutturali?: number;
  /** promemoria esplorativi rilevati nel grafo filosofico */
  promemoria?: number;
  /** elementi dichiarati come obiezioni nella ricostruzione filosofica */
  obiezioniTeoriche?: number;
  /** obiettivi dichiarati in Problem */
  obiettivi: number;
  /** alternative dichiarate in Decision */
  alternative: number;
  /** revisioni conservate nello storico (letto a parte: `readCatalog` non lo paga) */
  revisioni?: number;
  /** obiezioni umane registrate su questo caso (letto a parte, come `revisioni`) */
  obiezioni?: number;
  /** se il file non si legge o non si parsa, qui c'è il perché */
  errore: CatalogError | null;
}

/** Cerca la cartella `cases/` risalendo dal cwd; RAGIO_CASES_DIR ha la precedenza. */
export function casesDir(): string | null {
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

/** I nomi delle cartelle che non si visitano mai, a nessun livello. */
const RISERVATE = new Set(CARTELLE_RISERVATE);

interface Trovato {
  id: string;
  file: string;
  cartella: string;
  percorsoAssoluto: string;
}

/**
 * Cammina l'albero di `cases/` e restituisce i file `.ragio` trovati, con il
 * loro id. Le cartelle riservate non si visitano; i collegamenti simbolici non
 * si seguono (una `Dirent` di tipo link non è né file né cartella), così la
 * lettura non può uscire dalla cartella dei casi per una scorciatoia del
 * filesystem.
 */
async function cammina(radice: string): Promise<Trovato[]> {
  const out: Trovato[] = [];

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
        if (RISERVATE.has(v.name)) continue;
        await visita(join(assoluta, v.name), rel);
        continue;
      }
      if (!v.isFile() || !v.name.toLowerCase().endsWith(".ragio")) continue;
      out.push({
        id: rel.replace(/\.ragio$/i, ""),
        file: rel,
        cartella: relativa,
        percorsoAssoluto: join(assoluta, v.name),
      });
    }
  }

  await visita(radice, "");
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

function erroreDa(parsed: ParseResult & { ok: false }): CatalogError {
  return {
    line: parsed.errore.line,
    message: parsed.errore.message,
    hint: parsed.errore.hint,
  };
}

/** Riassume un caso letto: conteggi e stato, senza giudizio. */
export function riassumi(t: Trovato, parsed: ParseResult): CatalogEntry {
  const base = { id: t.id, file: t.file, cartella: t.cartella, nome: t.id.slice(t.cartella === "" ? 0 : t.cartella.length + 1) };
  if (!parsed.ok) {
    return {
      ...base,
      titolo: null,
      caso: null,
      elementi: 0,
      relazioni: 0,
      stantii: 0,
      reperti: 0,
      obiettivi: 0,
      alternative: 0,
      errore: erroreDa(parsed),
    };
  }
  const rag = parsed.ragionamento;
  const report = rag.profilo === "filosofia" ? null : validate(rag);
  const analisiFilosofica = rag.profilo === "filosofia" ? analyzePhilosophy(rag) : null;
  const reperti = report
    ? report.lacune.length + report.fallacie.length + report.difetti.length + report.sospetti.length + report.stantii.length
    : 0;
  return {
    ...base,
    titolo: rag.titolo,
    profilo: rag.profilo,
    caso: rag.caso,
    elementi: rag.elementi.length,
    relazioni: rag.relazioniFilosofiche?.length ?? 0,
    stantii: report?.stantii.length ?? 0,
    reperti,
    rilieviStrutturali:
      analisiFilosofica?.filter((finding) => finding.category === "strutturale").length ?? 0,
    promemoria: analisiFilosofica?.filter((finding) => finding.category === "promemoria").length ?? 0,
    obiezioniTeoriche: rag.profilo === "filosofia"
      ? rag.elementi.filter((element) => element.natura === "obiezione").length
      : undefined,
    obiettivi: rag.profilo === "filosofia" ? 0 : rag.elementi.filter((e) => e.natura === "obiettivo").length,
    alternative: rag.profilo === "filosofia" ? 0 : rag.elementi.filter((e) => e.natura === "alternativa").length,
    errore: null,
  };
}

/**
 * L'elenco del catalogo, piatto e in ordine di id. Un file illeggibile o non
 * parsabile diventa una voce in errore: un caso rotto è un caso elencato, non
 * una pagina caduta.
 */
export async function readCatalog(): Promise<CatalogEntry[]> {
  const dir = casesDir();
  if (!dir) return [];
  const trovati = await cammina(dir);
  const out: CatalogEntry[] = [];
  for (const t of trovati) {
    try {
      const source = await fs.readFile(t.percorsoAssoluto, "utf8");
      out.push(riassumi(t, parse(source)));
    } catch (e) {
      out.push({
        id: t.id,
        file: t.file,
        cartella: t.cartella,
        nome: t.id.slice(t.cartella === "" ? 0 : t.cartella.length + 1),
        titolo: null,
        caso: null,
        elementi: 0,
        stantii: 0,
        reperti: 0,
        obiettivi: 0,
        alternative: 0,
        errore: { message: e instanceof Error ? e.message : "il file non è leggibile" },
      });
    }
  }
  return out;
}

/** Le cartelle del catalogo, comprese quelle che non contengono casi. */
export async function readCartelle(): Promise<string[]> {
  const dir = casesDir();
  if (!dir) return [];
  const out = new Set<string>();
  async function visita(assoluta: string, relativa: string): Promise<void> {
    let voci;
    try {
      voci = await fs.readdir(assoluta, { withFileTypes: true });
    } catch {
      return;
    }
    for (const v of voci) {
      if (!v.isDirectory() || v.name.startsWith(".") || RISERVATE.has(v.name)) continue;
      const rel = relativa === "" ? v.name : `${relativa}/${v.name}`;
      out.add(rel);
      await visita(join(assoluta, v.name), rel);
    }
  }
  await visita(dir, "");
  return [...out].sort((a, b) => a.localeCompare(b));
}

export interface CasoCaricato {
  id: string;
  file: string;
  cartella: string;
  /** percorso assoluto su disco */
  percorso: string;
  source: string;
  parsed: ParseResult;
}

/** Il percorso assoluto di un caso, o null se l'id non è valido. */
export function percorsoCaso(id: string, casi = casesDir()): string | null {
  if (!idCasoValido(id) || !casi) return null;
  return join(casi, nomeFile(id));
}

/** Legge un singolo caso. Restituisce null se l'id non è valido o il file non esiste. */
export async function loadCase(id: string): Promise<CasoCaricato | null> {
  const casi = casesDir();
  const percorso = percorsoCaso(id, casi);
  if (!percorso) return null;
  let source: string;
  try {
    source = await fs.readFile(percorso, "utf8");
  } catch {
    return null;
  }
  const cartella = id.includes("/") ? id.slice(0, id.lastIndexOf("/")) : "";
  return { id, file: nomeFile(id), cartella, percorso, source, parsed: parse(source) };
}

/** Il caso predefinito: il Vajont se c'è, altrimenti il primo del catalogo. */
export function casoPredefinito(catalog: CatalogEntry[]): CatalogEntry | null {
  return (
    catalog.find((c) => c.id === "decisioni/infrastrutture/vajont-1963") ??
    catalog.find((c) => c.nome === "vajont-1963") ??
    catalog[0] ??
    null
  );
}

export function ragionamentoDi(caricato: CasoCaricato | null): Ragionamento | null {
  if (!caricato || !caricato.parsed.ok) return null;
  return caricato.parsed.ragionamento;
}
