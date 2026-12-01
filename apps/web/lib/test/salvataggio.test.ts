// Test del salvataggio dei casi e dello storico delle versioni.
//
// Girano su una cartella temporanea (casi + storico propri): non toccano
// `cases/` e non lasciano revisioni di collaudo nello storico vero.

import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  impronta,
  listaRevisioni,
  salvaCaso,
  testoRevisione,
} from "../salvataggio.ts";
import { conteggioDiff, diffRighe, contaRighe } from "../diff.ts";

const CASO = `ragionamento "prova"
caso "un caso di prova"
decisore d: "chi decide"
interessato i: "chi subisce"
documento doc: "una fonte" @ https://example.org/a
elemento r1 :: entita
  dice "un fatto"
  fonte "la fonte" @ https://example.org/a
elemento o1 :: obiettivo
  dice "che nessuno si faccia male"
elemento a1 :: alternativa
  dice "si fa così"
  adottata
  valuta o1
  dipende da r1
`;

async function ambiente(contenutoIniziale = CASO, nome = "prova-caso") {
  const radice = await fs.mkdtemp(join(tmpdir(), "ragio-salva-"));
  const casi = join(radice, "cases");
  const storico = join(radice, ".data", "storico");
  await fs.mkdir(casi, { recursive: true });
  await fs.writeFile(join(casi, `${nome}.ragio`), contenutoIniziale, "utf8");
  return {
    id: nome,
    dirs: { casi, storico },
    fileCaso: join(casi, `${nome}.ragio`),
    leggi: () => fs.readFile(join(casi, `${nome}.ragio`), "utf8"),
    pulisci: () => fs.rm(radice, { recursive: true, force: true }),
  };
}

test("il salvataggio scrive il file e conserva la versione precedente", async () => {
  const a = await ambiente();
  try {
    const modificato = CASO.replace('dice "un fatto"', 'dice "un fatto verificato"');
    const esito = await salvaCaso({
      id: a.id,
      contenuto: modificato,
      improntaAttesa: impronta(CASO),
      dirs: a.dirs,
    });
    assert.equal(esito.ok, true);
    assert.equal(esito.ok && esito.stato, "scritto");
    assert.equal(await a.leggi(), modificato);

    const revisioni = await listaRevisioni(a.id, a.dirs);
    assert.equal(revisioni.length, 1);
    assert.equal(revisioni[0].elementi, 3);
    assert.equal(revisioni[0].parsabile, true);
    // la prima revisione è il punto di partenza: la versione originale
    assert.equal(await testoRevisione(a.id, revisioni[0].id, a.dirs), CASO);
    assert.match(revisioni[0].at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  } finally {
    await a.pulisci();
  }
});

test("un testo che non parsa è rifiutato e nulla viene scritto", async () => {
  const a = await ambiente();
  try {
    const rotto = CASO.replace("elemento a1 :: alternativa", "elemento a1 :: alternativaa");
    const esito = await salvaCaso({
      id: a.id,
      contenuto: rotto,
      improntaAttesa: impronta(CASO),
      dirs: a.dirs,
    });
    assert.equal(esito.ok, false);
    assert.equal(esito.ok === false && esito.motivo, "non-parsabile");
    assert.ok(esito.ok === false && typeof esito.riga === "number" && esito.riga > 0);
    assert.ok(esito.ok === false && (esito.messaggio ?? "").length > 0);
    // il file è ancora quello di prima, e non è nata nessuna revisione
    assert.equal(await a.leggi(), CASO);
    assert.equal((await listaRevisioni(a.id, a.dirs)).length, 0);
  } finally {
    await a.pulisci();
  }
});

test("un file cambiato altrove dopo la lettura è rifiutato", async () => {
  const a = await ambiente();
  try {
    // qualcun altro scrive: l'impronta in mano al client non vale più
    await fs.writeFile(a.fileCaso, CASO.replace("un fatto", "un fatto altrui"), "utf8");
    const esito = await salvaCaso({
      id: a.id,
      contenuto: CASO.replace("un fatto", "un fatto mio"),
      improntaAttesa: impronta(CASO),
      dirs: a.dirs,
    });
    assert.equal(esito.ok, false);
    assert.equal(esito.ok === false && esito.motivo, "conflitto");
    // nulla è stato scritto: la versione dell'altro è intatta
    assert.match(await a.leggi(), /un fatto altrui/);
    assert.equal((await listaRevisioni(a.id, a.dirs)).length, 0);
  } finally {
    await a.pulisci();
  }
});

test("salvare due volte accumula revisioni, dalla più recente", async () => {
  const a = await ambiente();
  try {
    const uno = CASO.replace('dice "un fatto"', 'dice "prima modifica"');
    const due = uno.replace('dice "si fa così"', 'dice "seconda modifica"');

    const e1 = await salvaCaso({ id: a.id, contenuto: uno, improntaAttesa: impronta(CASO), dirs: a.dirs });
    assert.equal(e1.ok, true);
    const p1 = e1.ok && e1.stato === "scritto" ? e1.impronta : "";

    const e2 = await salvaCaso({ id: a.id, contenuto: due, improntaAttesa: p1, dirs: a.dirs });
    assert.equal(e2.ok, true);

    const revisioni = await listaRevisioni(a.id, a.dirs);
    assert.equal(revisioni.length, 2);
    // il più recente per primo: la revisione della prima modifica
    assert.equal(await testoRevisione(a.id, revisioni[0].id, a.dirs), uno);
    assert.equal(await testoRevisione(a.id, revisioni[1].id, a.dirs), CASO);
    assert.equal(await a.leggi(), due);
  } finally {
    await a.pulisci();
  }
});

test("il ripristino riporta il file indietro e conserva la versione scartata", async () => {
  const a = await ambiente();
  try {
    const uno = CASO.replace('dice "un fatto"', 'dice "prima modifica"');
    const e1 = await salvaCaso({ id: a.id, contenuto: uno, improntaAttesa: impronta(CASO), dirs: a.dirs });
    assert.equal(e1.ok, true);
    const p1 = e1.ok && e1.stato === "scritto" ? e1.impronta : "";
    const originale = (await listaRevisioni(a.id, a.dirs))[0];

    // ripristinare la revisione originale è un salvataggio il cui contenuto
    // viene dallo storico: passa dagli stessi controlli
    const testoOriginale = await testoRevisione(a.id, originale.id, a.dirs);
    assert.equal(testoOriginale, CASO);
    const r = await salvaCaso({ id: a.id, contenuto: testoOriginale!, improntaAttesa: p1, dirs: a.dirs });
    assert.equal(r.ok, true);
    assert.equal(await a.leggi(), CASO);

    // la versione scartata è nello storico: nessuna perdita
    const revisioni = await listaRevisioni(a.id, a.dirs);
    assert.equal(revisioni.length, 2);
    assert.equal(await testoRevisione(a.id, revisioni[0].id, a.dirs), uno);
  } finally {
    await a.pulisci();
  }
});

test("il ripristino è rifiutato se il file è cambiato altrove", async () => {
  const a = await ambiente();
  try {
    const uno = CASO.replace('dice "un fatto"', 'dice "prima modifica"');
    const e1 = await salvaCaso({ id: a.id, contenuto: uno, improntaAttesa: impronta(CASO), dirs: a.dirs });
    assert.equal(e1.ok, true);
    const originale = (await listaRevisioni(a.id, a.dirs))[0];
    const testoOriginale = await testoRevisione(a.id, originale.id, a.dirs);

    await fs.writeFile(a.fileCaso, uno.replace("prima modifica", "scritto da fuori"), "utf8");
    const r = await salvaCaso({
      id: a.id,
      contenuto: testoOriginale!,
      improntaAttesa: impronta(uno),
      dirs: a.dirs,
    });
    assert.equal(r.ok, false);
    assert.equal(r.ok === false && r.motivo, "conflitto");
    assert.match(await a.leggi(), /scritto da fuori/);
  } finally {
    await a.pulisci();
  }
});

test("salvare un testo identico al file non crea revisioni", async () => {
  const a = await ambiente();
  try {
    const esito = await salvaCaso({
      id: a.id,
      contenuto: CASO,
      improntaAttesa: impronta(CASO),
      dirs: a.dirs,
    });
    assert.equal(esito.ok, true);
    assert.equal(esito.ok && esito.stato, "nessuna-modifica");
    assert.equal((await listaRevisioni(a.id, a.dirs)).length, 0);
  } finally {
    await a.pulisci();
  }
});

test("le impronte distinguono contenuti diversi e non alterano il testo", async () => {
  const a = await ambiente();
  try {
    assert.equal(impronta(CASO), impronta(CASO));
    assert.notEqual(impronta(CASO), impronta(CASO + "\n"));
    assert.match(impronta(CASO), /^sha256:[0-9a-f]{64}$/);
    // il salvataggio non riscrive il testo: nessuna normalizzazione dei fine riga
    const conCrLf = CASO.replace(/\n/g, "\r\n");
    const esito = await salvaCaso({
      id: a.id,
      contenuto: conCrLf,
      improntaAttesa: impronta(CASO),
      dirs: a.dirs,
    });
    assert.equal(esito.ok, true);
    assert.equal(await a.leggi(), conCrLf);
  } finally {
    await a.pulisci();
  }
});

test("un id che tenta di uscire dalla cartella è rifiutato", async () => {
  const a = await ambiente();
  try {
    // da quando l'id di un caso è il suo percorso relativo, `a/b` NON è più un
    // id ostile: è un caso nella sottocartella `a`, che è organizzazione
    // fisica legittima. Restano ostili i percorsi che escono dal catalogo.
    for (const id of ["../segreto", "a/../../segreto", ".nascosto", "a/.nascosto", "", "a/../b", "a//b"]) {
      const esito = await salvaCaso({ id, contenuto: CASO, improntaAttesa: impronta(CASO), dirs: a.dirs });
      assert.equal(esito.ok, false, `doveva essere rifiutato: ${JSON.stringify(id)}`);
      assert.equal(esito.ok === false && esito.motivo, "caso-non-valido");
    }
  } finally {
    await a.pulisci();
  }
});

test("un caso scomparso dal disco è segnalato, non ricreato", async () => {
  const a = await ambiente();
  try {
    await fs.unlink(a.fileCaso);
    const esito = await salvaCaso({
      id: a.id,
      contenuto: CASO.replace("un fatto", "altro"),
      improntaAttesa: impronta(CASO),
      dirs: a.dirs,
    });
    assert.equal(esito.ok, false);
    assert.equal(esito.ok === false && esito.motivo, "caso-assente");
    await assert.rejects(a.leggi());
  } finally {
    await a.pulisci();
  }
});

// ---- confronto -----------------------------------------------------------

test("il confronto marca aggiunte e rimozioni e tiene le righe uguali", () => {
  const prima = "a\nb\nc";
  const dopo = "a\nB\nc\nd";
  const righe = diffRighe(prima, dopo);
  const c = conteggioDiff(righe);
  assert.equal(c.aggiunte, 2); // B e d
  assert.equal(c.rimosse, 1); // b
  assert.equal(c.uguali, 2); // a e c
  assert.deepEqual(
    righe.filter((r) => r.tipo !== "uguale").map((r) => `${r.tipo}:${r.testo}`),
    ["rimozione:b", "aggiunta:B", "aggiunta:d"]
  );
  // i numeri di riga restano coerenti con i due testi
  assert.deepEqual(
    righe.map((r) => [r.numeroDa, r.numeroA]),
    [
      [1, 1],
      [2, null],
      [null, 2],
      [3, 3],
      [null, 4],
    ]
  );
});

test("il confronto di un testo con se stesso non trova differenze", () => {
  const c = conteggioDiff(diffRighe(CASO, CASO));
  assert.equal(c.aggiunte, 0);
  assert.equal(c.rimosse, 0);
  assert.equal(c.uguali, contaRighe(CASO));
  assert.equal(conteggioDiff(diffRighe("", "")).uguali, 0);
});
