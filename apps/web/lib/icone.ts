// Il set curato delle icone delle cinque dimensioni.
//
// Ogni dimensione ha un elenco chiuso di alternative: un'etichetta leggibile e
// un identificatore stabile. Non c'è un campo libero, e non ci sono emoji: le
// icone sono disegni geometrici monocromi (li disegna
// `components/IconaDimensione.tsx`), così restano della stessa famiglia visiva
// in qualunque sistema operativo e in qualunque browser — l'apparato visivo del
// corpus deve essere lo stesso per chiunque lo apra.
//
// Perché un set chiuso e non un'emoji qualsiasi: un'emoji cambia forma da un
// sistema all'altro, porta con sé un colore proprio che sfugge al tema chiaro e
// scuro, e non ha un nome che si possa leggere. Un simbolo scelto da un elenco
// curato è informazione stabile: sta accanto al nome della dimensione e lo
// rende riconoscibile a colpo d'occhio.
//
// Questo modulo non contiene JSX: è importato dalle rotte API, dai test e dai
// componenti server, e non deve portarsi dietro React.

import { DIMENSIONI, DIMENSIONE_LABEL, type Dimensione } from "@ragio/core";

export interface VarianteIcona {
  /** identificatore stabile: è ciò che finisce su disco */
  id: string;
  /** il nome leggibile dell'icona, quello che il selettore mostra */
  etichetta: string;
  /** perché sta lì: che cosa mostra, in una riga */
  descrizione: string;
}

/**
 * Le alternative per ciascuna dimensione, nell'ordine in cui il selettore le
 * propone (la prima è anche il default). Ogni icona dice qualcosa della
 * dimensione, non è un ornamento intercambiabile.
 */
export const ICONE: Record<Dimensione, VarianteIcona[]> = {
  // Reality: il mondo, le entità e le loro relazioni.
  reality: [
    { id: "cubo", etichetta: "cubo", descrizione: "un oggetto con un volume e dei lati" },
    { id: "globo", etichetta: "globo", descrizione: "il mondo intero, con i suoi meridiani" },
    { id: "montagna", etichetta: "montagna", descrizione: "un fatto del territorio" },
    { id: "onda", etichetta: "onda", descrizione: "un fenomeno che si ripete" },
    { id: "griglia", etichetta: "griglia", descrizione: "una struttura di relazioni" },
  ],
  // Context: le condizioni attuali e il perimetro di osservazione.
  context: [
    { id: "cornice", etichetta: "cornice", descrizione: "il perimetro dentro cui si guarda" },
    { id: "cerchio", etichetta: "cerchio", descrizione: "un confine tracciato attorno al caso" },
    { id: "lampada", etichetta: "lampada", descrizione: "ciò che rischiara il campo di osservazione" },
    { id: "mappa", etichetta: "mappa", descrizione: "dove ci si trova, in che condizioni" },
    { id: "bussola", etichetta: "bussola", descrizione: "l'orientamento dentro il contesto" },
  ],
  // Scenario: gli eventi, le evoluzioni possibili, le incertezze.
  scenario: [
    { id: "biforcazione", etichetta: "biforcazione", descrizione: "un corso che si apre in due" },
    { id: "orizzonte", etichetta: "orizzonte", descrizione: "ciò che si vede avanti, non ancora accaduto" },
    { id: "dado", etichetta: "dado", descrizione: "il caso, l'esito non determinato" },
    { id: "nuvola", etichetta: "nuvola", descrizione: "l'incertezza che avvolge una previsione" },
    { id: "traiettoria", etichetta: "traiettoria", descrizione: "un percorso possibile verso il futuro" },
  ],
  // Problem: la criticità, gli obiettivi e i vincoli.
  problem: [
    { id: "bersaglio", etichetta: "bersaglio", descrizione: "l'obiettivo da centrare" },
    { id: "nodo", etichetta: "nodo", descrizione: "il punto in cui il ragionamento si stringe" },
    { id: "crepa", etichetta: "crepa", descrizione: "la frattura che rende critica la situazione" },
    { id: "lucchetto", etichetta: "lucchetto", descrizione: "il vincolo che chiude una strada" },
    { id: "segnale", etichetta: "segnale", descrizione: "l'avvertimento di un pericolo" },
  ],
  // Decision: le alternative, i criteri e le conseguenze.
  decision: [
    { id: "bilancia", etichetta: "bilancia", descrizione: "il criterio che pesa le alternative" },
    { id: "bivio", etichetta: "bivio", descrizione: "il punto in cui si sceglie la strada" },
    { id: "bandiera", etichetta: "bandiera", descrizione: "la scelta dichiarata e adottata" },
    { id: "faro", etichetta: "faro", descrizione: "la guida che orienta la scelta" },
    { id: "chiave", etichetta: "chiave", descrizione: "ciò che apre la via praticabile" },
  ],
};

/** L'icona che vale quando nessuno ha scelto: la prima dell'elenco. */
export const ICONA_PREDEFINITA: Record<Dimensione, string> = Object.fromEntries(
  DIMENSIONI.map((d) => [d, ICONE[d][0].id])
) as Record<Dimensione, string>;

/** Le icone di partenza, complete per tutte e cinque le dimensioni. */
export function iconePredefinite(): Icone {
  return { ...ICONA_PREDEFINITA };
}

/** La mappa dimensione → id dell'icona scelta. Sempre completa. */
export type Icone = Record<Dimensione, string>;

/** L'id di ogni icona del set, per dimensione (serve alla validazione). */
export function idAmmessi(dimensione: Dimensione): string[] {
  return ICONE[dimensione].map((v) => v.id);
}

/** La variante con quell'id, o null se non appartiene al set di quella dimensione. */
export function variante(dimensione: Dimensione, id: string): VarianteIcona | null {
  return ICONE[dimensione].find((v) => v.id === id) ?? null;
}

/**
 * Un id è ammesso per una dimensione solo se appartiene al suo elenco. Le icone
 * non si scambiano fra dimensioni: il «cubo» è di Reality e non lo si può
 * assegnare a Decision, perché ogni icona dice qualcosa della sua dimensione.
 */
export function iconaAmmessa(dimensione: Dimensione, id: string): boolean {
  return variante(dimensione, id) !== null;
}

export interface Scarto {
  dimensione: string;
  valore: string;
  motivo: string;
}

/**
 * Riporta un valore letto dal disco (o da una richiesta) alla forma completa e
 * legittima delle icone.
 *
 * Non lancia mai: un file scritto a mano, o rimasto da una versione precedente
 * con un id che nel frattempo è stato tolto dal set, non deve rompere la pagina.
 * Ogni scostamento diventa uno scarto dichiarabile, e al suo posto si usa il
 * default di quella dimensione.
 */
export function normalizzaIcone(grezzo: unknown): { icone: Icone; scarti: Scarto[] } {
  const icone = iconePredefinite();
  const scarti: Scarto[] = [];
  if (grezzo === null || grezzo === undefined) return { icone, scarti };
  if (typeof grezzo !== "object" || Array.isArray(grezzo)) {
    scarti.push({ dimensione: "", valore: String(grezzo).slice(0, 40), motivo: "il blocco delle icone non è un oggetto" });
    return { icone, scarti };
  }
  const oggetto = grezzo as Record<string, unknown>;
  for (const [chiave, valore] of Object.entries(oggetto)) {
    if (!DIMENSIONI.includes(chiave as Dimensione)) {
      scarti.push({ dimensione: chiave, valore: String(valore).slice(0, 40), motivo: "dimensione sconosciuta" });
      continue;
    }
    const dimensione = chiave as Dimensione;
    if (typeof valore !== "string" || valore === "") {
      scarti.push({ dimensione, valore: String(valore).slice(0, 40), motivo: "il valore non è un identificatore" });
      continue;
    }
    if (!iconaAmmessa(dimensione, valore)) {
      scarti.push({
        dimensione,
        valore,
        motivo: `«${valore}» non è fra le icone di ${DIMENSIONE_LABEL[dimensione]}`,
      });
      continue;
    }
    icone[dimensione] = valore;
  }
  return { icone, scarti };
}
