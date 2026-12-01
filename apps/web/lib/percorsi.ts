// Identità dei casi e geometria delle cartelle.
//
// Un caso è un file `.ragio` dentro `cases/`. Il suo identificatore è il
// **percorso relativo** alla cartella dei casi, senza estensione:
//
//     cases/vajont-1963.ragio            → id "vajont-1963"
//     cases/storici/vajont-1963.ragio    → id "storici/vajont-1963"
//
// Perché il percorso e non il solo nome del file: le cartelle sono
// organizzazione fisica, quindi due casi possono legittimamente chiamarsi allo
// stesso modo in due cartelle diverse. Con l'id = nome del file quei due casi
// avrebbero lo stesso identificatore, e con esso condividerebbero lo storico
// delle revisioni (`.data/storico/<id>/`) e le obiezioni (`caseId`): due casi
// distinti si mescolerebbero. Con l'id = percorso i due restano distinti.
//
// Il cambio di forma non richiede migrazione dei casi esistenti: un file che
// sta direttamente in `cases/` ha come percorso relativo il proprio nome, quindi
// l'id di `vajont-1963.ragio` è `vajont-1963` prima e dopo. I link
// `?caso=vajont-1963&sel=…` e `/api/corpus` continuano a funzionare, e lo
// storico che stava in `.data/storico/vajont-1963/` resta esattamente dove
// l'id nuovo lo cerca.
//
// Solo quando un caso *si sposta* il suo id cambia: e lo spostamento è
// un'operazione sola che porta con sé file, storico e obiezioni (lib/casi.ts).

/** Un segmento di percorso ammesso: nome di file, non «.», non «..». */
const SEGMENTO = /^[a-z0-9][a-z0-9._-]*$/i;

const LUNGHEZZA_MASSIMA_ID = 200;
const LUNGHEZZA_MASSIMA_SEGMENTO = 80;

/** I nomi delle cartelle che non fanno parte del catalogo, a nessun livello. */
export const CARTELLE_RISERVATE = ["superati"];

function segmentiValidi(percorso: string): string[] | null {
  if (percorso === "" || percorso.length > LUNGHEZZA_MASSIMA_ID) return null;
  if (percorso.startsWith("/") || percorso.includes("\\") || percorso.includes("\0")) return null;
  if (/[\u0000-\u001f\u007f]/.test(percorso)) return null;
  const segmenti = percorso.split("/");
  for (const s of segmenti) {
    if (s === "." || s === "..") return null;
    if (s.length > LUNGHEZZA_MASSIMA_SEGMENTO) return null;
    if (!SEGMENTO.test(s)) return null;
    // un nome che finisce con il punto è ambiguo su alcuni filesystem
    if (s.endsWith(".")) return null;
  }
  return segmenti;
}

/**
 * Un id di caso valido è un percorso relativo di nomi di file: niente radici
 * assolute, niente `..`, niente segmenti nascosti, niente separatori Windows.
 */
export function idCasoValido(id: string): boolean {
  return segmentiValidi(id) !== null;
}

/** Una cartella valida è un percorso relativo di nomi di cartella. */
export function cartellaValida(percorso: string): boolean {
  return segmentiValidi(percorso) !== null && !toccaRiservate(percorso.split("/"));
}

/** Il primo segmento riservato toccato, o null: `superati/` sta fuori dal catalogo. */
export function segmentoRiservato(percorso: string): string | null {
  const primo = percorso.split("/")[0];
  return CARTELLE_RISERVATE.includes(primo) ? primo : null;
}

function toccaRiservate(segmenti: string[]): boolean {
  return segmenti.some((s) => CARTELLE_RISERVATE.includes(s));
}

/** `storici` + `vajont` → `storici/vajont`, senza doppie barre. */
export function unisciPercorso(cartella: string, nome: string): string {
  const c = cartella.replace(/^\/+|\/+$/g, "");
  return c === "" ? nome : `${c}/${nome}`;
}

/** La cartella che contiene un id, vuota se sta nella radice del catalogo. */
export function cartellaDi(id: string): string {
  const i = id.lastIndexOf("/");
  return i === -1 ? "" : id.slice(0, i);
}

/** Il nome dell'ultimo segmento di un id. */
export function nomeDi(id: string): string {
  const i = id.lastIndexOf("/");
  return i === -1 ? id : id.slice(i + 1);
}

/** Il nome del file su disco di un caso: `<id>.ragio`. */
export function nomeFile(id: string): string {
  return `${id}.ragio`;
}

// ---------------------------------------------------------------------------
// Dai nomi che scrive l'utente agli identificatori
// ---------------------------------------------------------------------------

export type NomeNonValido = { ok: false; messaggio: string };
export type NomeValido = { ok: true; id: string };

/**
 * Il nome che l'utente scrive diventa un id: minuscolo, senza accenti, spazi e
 * punteggiatura ridotti a trattini.
 *
 * I nomi che *tentano di uscire dalla cartella* non vengono ripuliti in
 * silenzio: si rifiutano con un messaggio. Ripulire `../x` in `x` sarebbe una
 * correzione invisibile, e l'utente crederebbe di aver creato un caso dove
 * invece ne è nato un altro.
 */
export function daNomeAId(nome: string): NomeValido | NomeNonValido {
  const grezzo = nome.trim();
  if (grezzo === "") return { ok: false, messaggio: "Il nome del caso è vuoto." };
  if (grezzo.length > LUNGHEZZA_MASSIMA_SEGMENTO) {
    return { ok: false, messaggio: `Il nome è troppo lungo (massimo ${LUNGHEZZA_MASSIMA_SEGMENTO} caratteri).` };
  }
  if (grezzo.includes("/") || grezzo.includes("\\")) {
    return {
      ok: false,
      messaggio:
        "Un nome di caso non può contenere «/» o «\\»: la cartella di destinazione si sceglie a parte, nell'apposito campo.",
    };
  }
  if (grezzo.includes("..")) {
    return { ok: false, messaggio: "Un nome di caso non può contenere «..»: non è un percorso." };
  }
  if (grezzo.startsWith(".")) {
    return { ok: false, messaggio: "Un nome di caso non può cominciare con un punto: sarebbe un file nascosto." };
  }
  if (/[\u0000-\u001f\u007f]/.test(grezzo)) {
    return { ok: false, messaggio: "Il nome contiene caratteri di controllo." };
  }
  if (/[*?"<>|:]/.test(grezzo)) {
    return { ok: false, messaggio: "Il nome contiene caratteri non ammessi (* ? \" < > | :)." };
  }

  const senzaEstensione = grezzo.replace(/\.ragio$/i, "");
  const senzaAccenti = senzaEstensione.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const id = senzaAccenti
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/[-_.]{2,}/g, "-")
    .replace(/^[-_.]+/, "")
    .replace(/[-_.]+$/, "");

  if (id === "" || !idCasoValido(id)) {
    return {
      ok: false,
      messaggio:
        "Dal nome non si ricava un identificatore utilizzabile: servono lettere o cifre (per esempio «nuovo-caso»).",
    };
  }
  return { ok: true, id };
}

/** Il nome di una cartella: stesso controllo, ma può essere annidata (`storici/anni-60`). */
export function daNomeACartella(nome: string): NomeValido | NomeNonValido {
  const digitato = nome.trim();
  if (digitato.startsWith("/") || /^[a-zA-Z]:/.test(digitato)) {
    return {
      ok: false,
      messaggio: "La cartella si indica con un percorso relativo dentro il catalogo (per esempio «storici»), non con un percorso assoluto.",
    };
  }
  const grezzo = digitato.replace(/^\/+|\/+$/g, "");
  if (grezzo === "") return { ok: false, messaggio: "Il nome della cartella è vuoto." };
  const segmenti = grezzo.split("/");
  const out: string[] = [];
  for (const s of segmenti) {
    if (s === "") return { ok: false, messaggio: "Il percorso della cartella ha una barra doppia." };
    if (s === "." || s === "..") {
      return { ok: false, messaggio: "Il percorso della cartella non può contenere «.» o «..»." };
    }
    if (CARTELLE_RISERVATE.includes(s.trim().toLowerCase())) {
      return {
        ok: false,
        messaggio: `«${s}» è una cartella riservata: «superati» sta fuori dal catalogo per costruzione.`,
      };
    }
    const r = daNomeAId(s);
    if (!r.ok) return r;
    out.push(r.id);
  }
  const percorso = out.join("/");
  if (!cartellaValido(percorso)) {
    return { ok: false, messaggio: "Il percorso della cartella non è valido." };
  }
  return { ok: true, id: percorso };
}

function cartellaValido(percorso: string): boolean {
  return cartellaValida(percorso);
}
