// Confronto riga per riga fra due testi.
//
// Serve a due cose sole: dire quante righe cambiano prima di sovrascrivere un
// caso, e mostrare in modo leggibile che cosa è stato aggiunto e che cosa è
// stato tolto fra due revisioni. Non è un algoritmo di diff da editor: non
// produce "hunk", non raggruppa, non rileva spostamenti. Prefisso e suffisso
// comuni si tolgono subito, il mezzo si allinea con una LCS; su testi enormi,
// dove la tabella esploderebbe, si degrada a "tutto tolto, tutto aggiunto",
// che resta vero anche se poco fine.

export type TipoRigaDiff = "uguale" | "aggiunta" | "rimozione";

export interface RigaDiff {
  tipo: TipoRigaDiff;
  testo: string;
  /** numero di riga nella versione di partenza; null per una riga aggiunta */
  numeroDa: number | null;
  /** numero di riga nella versione di arrivo; null per una riga rimossa */
  numeroA: number | null;
}

/** Oltre questa dimensione della tabella LCS si rinuncia all'allineamento. */
const CELLE_MASSIME = 4_000_000;

function split(testo: string): string[] {
  // il testo vuoto è zero righe, non una riga vuota: altrimenti un file vuoto
  // conterebbe come "una riga modificata" rispetto a se stesso
  if (testo === "") return [];
  return testo.replace(/\r\n/g, "\n").split("\n");
}

/** Coppie (i, j) di righe uguali secondo una LCS, in ordine crescente. */
function lcs(a: string[], b: string[]): Array<[number, number]> {
  const n = a.length;
  const m = b.length;
  if (n === 0 || m === 0) return [];
  if (n * m > CELLE_MASSIME) return [];
  // tabella (n+1) × (m+1) di lunghezze, poi si risale dalla coda
  const w = m + 1;
  const t = new Int32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      t[i * w + j] =
        a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    }
  }
  const coppie: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      coppie.push([i, j]);
      i++;
      j++;
    } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  return coppie;
}

/**
 * Diff riga per riga fra `prima` e `dopo`.
 * Le righe uguali hanno entrambi i numeri, le aggiunte solo quello d'arrivo,
 * le rimozioni solo quello di partenza.
 */
export function diffRighe(prima: string, dopo: string): RigaDiff[] {
  const A = split(prima);
  const B = split(dopo);

  let p = 0;
  while (p < A.length && p < B.length && A[p] === B[p]) p++;
  let s = 0;
  while (s < A.length - p && s < B.length - p && A[A.length - 1 - s] === B[B.length - 1 - s]) s++;

  const out: RigaDiff[] = [];
  for (let i = 0; i < p; i++) {
    out.push({ tipo: "uguale", testo: A[i], numeroDa: i + 1, numeroA: i + 1 });
  }

  const aMid = A.slice(p, A.length - s);
  const bMid = B.slice(p, B.length - s);
  const coppie = lcs(aMid, bMid);
  let ia = 0;
  let ib = 0;
  const rimozione = (k: number) =>
    out.push({ tipo: "rimozione", testo: aMid[k], numeroDa: p + k + 1, numeroA: null });
  const aggiunta = (k: number) =>
    out.push({ tipo: "aggiunta", testo: bMid[k], numeroDa: null, numeroA: p + k + 1 });

  for (const [i, j] of coppie) {
    while (ia < i) {
      rimozione(ia);
      ia++;
    }
    while (ib < j) {
      aggiunta(ib);
      ib++;
    }
    out.push({ tipo: "uguale", testo: aMid[i], numeroDa: p + i + 1, numeroA: p + j + 1 });
    ia = i + 1;
    ib = j + 1;
  }
  while (ia < aMid.length) {
    rimozione(ia);
    ia++;
  }
  while (ib < bMid.length) {
    aggiunta(ib);
    ib++;
  }

  for (let k = 0; k < s; k++) {
    const da = A.length - s + k + 1;
    const a = B.length - s + k + 1;
    out.push({ tipo: "uguale", testo: A[A.length - s + k], numeroDa: da, numeroA: a });
  }
  return out;
}

export interface ConteggioDiff {
  aggiunte: number;
  rimosse: number;
  uguali: number;
}

export function conteggioDiff(righe: RigaDiff[]): ConteggioDiff {
  const c: ConteggioDiff = { aggiunte: 0, rimosse: 0, uguali: 0 };
  for (const r of righe) {
    if (r.tipo === "aggiunta") c.aggiunte++;
    else if (r.tipo === "rimozione") c.rimosse++;
    else c.uguali++;
  }
  return c;
}

/** Righe che differiscono, in qualunque direzione. */
export function righeCambiate(c: ConteggioDiff): number {
  return c.aggiunte + c.rimosse;
}

/** Quante righe contiene un testo (zero per il testo vuoto). */
export function contaRighe(testo: string): number {
  return split(testo).length;
}
