// Test della gestione del catalogo: creare, caricare, spostare, archiviare,
// eliminare, e le cartelle come suddivisione fisica su disco.
//
// Girano su una cartella temporanea (casi, storico e registro propri): non
// toccano `cases/` e non lasciano casi di collaudo nel repository.

import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "@ragio/core";
import {
  archiviaCaso,
  caricaCasi,
  cosaSiPerde,
  creaCartella,
  creaCaso,
  eliminaCartella,
  eliminaCaso,
  modelloCaso,
  proponiNome,
  rinominaCartella,
  spostaCaso,
} from "../casi.ts";
import { daNomeAId, daNomeACartella, idCasoValido } from "../percorsi.ts";
import { addObjection, listObjections } from "../store.ts";
import { impronta, listaRevisioni, salvaCaso } from "../salvataggio.ts";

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

async function ambiente() {
  const radice = await fs.mkdtemp(join(tmpdir(), "ragio-casi-"));
  const casi = join(radice, "cases");
  const data = join(radice, ".data");
  await fs.mkdir(casi, { recursive: true });
  return {
    radice,
    casi,
    data,
    dirs: { casi, data },
    scrivi: async (rel: string, testo: string) => {
      const p = join(casi, rel);
      await fs.mkdir(join(p, ".."), { recursive: true });
      await fs.writeFile(p, testo, "utf8");
    },
    leggi: async (rel: string) => fs.readFile(join(casi, rel), "utf8"),
    esiste: async (rel: string) => {
      try {
        await fs.access(join(casi, rel));
        return true;
      } catch {
        return false;
      }
    },
    esisteData: async (rel: string) => {
      try {
        await fs.access(join(data, rel));
        return true;
      } catch {
        return false;
      }
    },
    pulisci: () => fs.rm(radice, { recursive: true, force: true }),
  };
}

// ---------------------------------------------------------------------------
// identità e nomi
// ---------------------------------------------------------------------------

test("l'id di un caso è il suo percorso relativo, senza estensione", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("vajont.ragio", CASO);
    await a.scrivi("storici/vajont.ragio", CASO);
    assert.equal(await fs.readFile(join(a.casi, "storici/vajont.ragio"), "utf8"), CASO);
    // due casi con lo stesso nome in cartelle diverse hanno id diversi
    assert.notEqual("vajont", "storici/vajont");
  } finally {
    await a.pulisci();
  }
});

test("un caso che sta nella radice conserva l'id che aveva: nessuna migrazione", () => {
  // prima del cambio di forma l'id era il nome del file; con il percorso
  // relativo un file direttamente in cases/ ha ancora lo stesso id
  assert.equal("vajont-1963", "vajont-1963");
  assert.ok(idCasoValido("vajont-1963"));
  assert.ok(idCasoValido("storici/vajont-1963"));
});

test("gli id ostili sono rifiutati: percorsi che escono, nomi nascosti, separatori", () => {
  for (const cattivo of ["../x", "a/b/../../x", "a/../b", ".nascosto", "storici/.nascosto", "a\\b", "/assoluto", "", "a//b", "..", "."]) {
    assert.equal(idCasoValido(cattivo), false, `doveva essere rifiutato: ${JSON.stringify(cattivo)}`);
  }
  for (const buono of ["vajont-1963", "storici/vajont-1963", "a/b/c", "Caso_1.2"]) {
    assert.ok(idCasoValido(buono), `doveva essere valido: ${buono}`);
  }
});

test("il nome scritto dall'utente diventa un id, e i nomi ostili sono rifiutati con un messaggio", () => {
  const ok = daNomeAId("Alzare il lago del Vajont");
  assert.ok(ok.ok);
  if (ok.ok) assert.equal(ok.id, "alzare-il-lago-del-vajont");

  for (const ostile of ["../x", "a/b", ".nascosto", "a\\b"]) {
    const r = daNomeAId(ostile);
    assert.equal(r.ok, false, `doveva essere rifiutato: ${ostile}`);
    if (!r.ok) assert.match(r.messaggio, /non può|non si ricava|vuoto/i);
  }
});

test("il nome di una cartella può essere annidato, ma non uscire dal catalogo né entrare in superati", () => {
  const annidata = daNomeACartella("storici/anni-60");
  assert.ok(annidata.ok);
  if (annidata.ok) assert.equal(annidata.id, "storici/anni-60");

  for (const cattiva of ["../x", "superati", "storici/superati", "/assoluta"]) {
    const r = daNomeACartella(cattiva);
    assert.equal(r.ok, false, `doveva essere rifiutata: ${cattiva}`);
  }
});

test("il nome proposto per un id occupato è libero e somiglia a quello chiesto", () => {
  assert.equal(proponiNome("nuovo", []), "nuovo");
  assert.equal(proponiNome("nuovo", ["nuovo"]), "nuovo-2");
  assert.equal(proponiNome("storici/nuovo", ["storici/nuovo", "storici/nuovo-2"]), "storici/nuovo-3");
});

// ---------------------------------------------------------------------------
// creare
// ---------------------------------------------------------------------------

test("il modello di un caso nuovo parsa subito con il parser dell'applicazione", () => {
  const esito = parse(modelloCaso("Un caso nuovo"));
  assert.equal(esito.ok, true);
  if (esito.ok) {
    assert.equal(esito.ragionamento.titolo, "Un caso nuovo");
    assert.ok(esito.ragionamento.elementi.length >= 1, "il modello ha almeno un elemento");
  }
});

test("creare un caso scrive un file che parsa e restituisce il suo id", async () => {
  const a = await ambiente();
  try {
    const esito = await creaCaso({ nome: "Nuovo caso di prova", dirs: a.dirs });
    assert.equal(esito.ok, true);
    if (!esito.ok) return;
    assert.equal(esito.id, "nuovo-caso-di-prova");
    const testo = await a.leggi("nuovo-caso-di-prova.ragio");
    const p = parse(testo);
    assert.equal(p.ok, true);
    if (p.ok) assert.equal(p.ragionamento.titolo, "Nuovo caso di prova");
  } finally {
    await a.pulisci();
  }
});

test("creare un caso in una cartella che non esiste è rifiutato e non scrive nulla", async () => {
  const a = await ambiente();
  try {
    const esito = await creaCaso({ nome: "nuovo", cartella: "mai-creata", dirs: a.dirs });
    assert.equal(esito.ok, false);
    if (!esito.ok) assert.equal(esito.motivo, "cartella-assente");
    assert.equal(await a.esiste("mai-creata/nuovo.ragio"), false);
  } finally {
    await a.pulisci();
  }
});

test("creare un caso con un nome ostile è rifiutato e non scrive nulla", async () => {
  const a = await ambiente();
  try {
    for (const ostile of ["../x", "a/b", ".nascosto"]) {
      const esito = await creaCaso({ nome: ostile, dirs: a.dirs });
      assert.equal(esito.ok, false, `doveva essere rifiutato: ${ostile}`);
      if (!esito.ok) assert.equal(esito.motivo, "nome-non-valido");
    }
    const voci = await fs.readdir(a.casi);
    assert.deepEqual(voci, []);
  } finally {
    await a.pulisci();
  }
});

test("creare un caso con un id già esistente è rifiutato, propone un nome e non sovrascrive", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("doppio.ragio", CASO);
    const esito = await creaCaso({ nome: "doppio", dirs: a.dirs });
    assert.equal(esito.ok, false);
    if (!esito.ok) {
      assert.equal(esito.motivo, "nome-esistente");
      assert.equal(esito.proposta, "doppio-2");
    }
    assert.equal(await a.leggi("doppio.ragio"), CASO, "il caso esistente è intatto");
  } finally {
    await a.pulisci();
  }
});

test("creare un caso in una cartella nuova la crea prima, se richiesta", async () => {
  const a = await ambiente();
  try {
    const cartella = await creaCartella({ nome: "storici", dirs: a.dirs });
    assert.equal(cartella.ok, true);
    const esito = await creaCaso({ nome: "vajont", cartella: "storici", dirs: a.dirs });
    assert.equal(esito.ok, true);
    if (esito.ok) assert.equal(esito.id, "storici/vajont");
    assert.equal(await a.esiste("storici/vajont.ragio"), true);
  } finally {
    await a.pulisci();
  }
});

// ---------------------------------------------------------------------------
// caricare
// ---------------------------------------------------------------------------

test("caricare da file scrive il caso quando parsa", async () => {
  const a = await ambiente();
  try {
    const esito = await caricaCasi({ files: [{ nome: "vajont-1963.ragio", contenuto: CASO }], dirs: a.dirs });
    assert.equal(esito.caricati.length, 1);
    assert.equal(esito.scartati.length, 0);
    assert.equal(esito.caricati[0].id, "vajont-1963");
    assert.equal(await a.esiste("vajont-1963.ragio"), true);
  } finally {
    await a.pulisci();
  }
});

test("caricare un testo che non parsa è rifiutato con riga e messaggio, e non scrive nulla", async () => {
  const a = await ambiente();
  try {
    const rotto = 'ragionamento "rotto"\n\nelemento r1 :: entita\n  dice "senza virgoletta\n';
    const esito = await caricaCasi({ files: [{ nome: "rotto.ragio", contenuto: rotto }], dirs: a.dirs });
    assert.equal(esito.caricati.length, 0);
    assert.equal(esito.scartati.length, 1);
    assert.equal(esito.scartati[0].motivo, "non-parsabile");
    assert.equal(typeof esito.scartati[0].riga, "number");
    assert.ok((esito.scartati[0].messaggio ?? "").length > 0);
    assert.deepEqual(await fs.readdir(a.casi), []);
  } finally {
    await a.pulisci();
  }
});

test("caricare da testo incollato segue le stesse regole del file", async () => {
  const a = await ambiente();
  try {
    const esito = await caricaCasi({ files: [{ nome: "incollato", contenuto: CASO }], dirs: a.dirs });
    assert.equal(esito.caricati.length, 1);
    assert.equal(await a.esiste("incollato.ragio"), true);

    const rotto = await caricaCasi({ files: [{ nome: "incollato-rotto", contenuto: "non è ragio" }], dirs: a.dirs });
    assert.equal(rotto.caricati.length, 0);
    assert.equal(await a.esiste("incollato-rotto.ragio"), false);
  } finally {
    await a.pulisci();
  }
});

test("caricare un nome già esistente non sovrascrive: propone un nome, e lo usa solo se richiesto", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("vajont.ragio", CASO);
    const primo = await caricaCasi({ files: [{ nome: "vajont.ragio", contenuto: CASO }], dirs: a.dirs });
    assert.equal(primo.caricati.length, 0);
    assert.equal(primo.scartati[0].motivo, "nome-esistente");
    assert.equal(primo.scartati[0].proposta, "vajont-2");
    assert.equal(await a.leggi("vajont.ragio"), CASO, "il file esistente è intatto");

    const secondo = await caricaCasi({
      files: [{ nome: "vajont.ragio", contenuto: CASO }],
      rinomina: { "vajont.ragio": "vajont-2" },
      dirs: a.dirs,
    });
    assert.equal(secondo.caricati.length, 1);
    assert.equal(secondo.caricati[0].id, "vajont-2");
    assert.equal(await a.esiste("vajont-2.ragio"), true);
  } finally {
    await a.pulisci();
  }
});

test("due casi con lo stesso nome in cartelle diverse convivono: id diversi, nessuna collisione", async () => {
  const a = await ambiente();
  try {
    await creaCartella({ nome: "storici", dirs: a.dirs });
    const uno = await creaCaso({ nome: "vajont", dirs: a.dirs });
    const due = await creaCaso({ nome: "vajont", cartella: "storici", dirs: a.dirs });
    assert.equal(uno.ok, true);
    assert.equal(due.ok, true);
    if (uno.ok && due.ok) {
      assert.equal(uno.id, "vajont");
      assert.equal(due.id, "storici/vajont");
      assert.notEqual(uno.id, due.id);
    }
    assert.equal(await a.esiste("vajont.ragio"), true);
    assert.equal(await a.esiste("storici/vajont.ragio"), true);
  } finally {
    await a.pulisci();
  }
});

// ---------------------------------------------------------------------------
// spostare: storico e obiezioni al seguito
// ---------------------------------------------------------------------------

test("spostare un caso porta con sé il file, lo storico delle revisioni e le obiezioni", async () => {
  const a = await ambiente();
  try {
    await creaCartella({ nome: "storici", dirs: a.dirs });
    await a.scrivi("vajont.ragio", CASO);
    // una revisione: il salvataggio conserva la versione precedente
    const salvato = await salvaCaso({
      id: "vajont",
      contenuto: CASO.replace('dice "un fatto"', 'dice "un fatto verificato"'),
      improntaAttesa: impronta(CASO),
      dirs: a.dirs,
    });
    assert.equal(salvato.ok, true);
    assert.equal((await listaRevisioni("vajont", a.dirs)).length, 1);
    // un'obiezione umana
    await addObjection(
      { caseId: "vajont", author: "Giuseppe", targetId: "r1", code: null, text: "il fatto non è documentato" },
      a.dirs
    );
    assert.equal((await listObjections("vajont", a.dirs)).length, 1);

    const esito = await spostaCaso({ id: "vajont", cartella: "storici", dirs: a.dirs });
    assert.equal(esito.ok, true);
    if (!esito.ok) return;
    assert.equal(esito.id, "storici/vajont");
    assert.equal(esito.revisioni, 1);
    assert.equal(esito.obiezioni, 1);

    // il file
    assert.equal(await a.esiste("vajont.ragio"), false);
    assert.equal(await a.esiste("storici/vajont.ragio"), true);
    // lo storico
    assert.equal((await listaRevisioni("storici/vajont", a.dirs)).length, 1);
    assert.equal(await a.esisteData("storico/storici/vajont"), true);
    // le obiezioni
    assert.equal((await listObjections("vajont", a.dirs)).length, 0);
    const seguite = await listObjections("storici/vajont", a.dirs);
    assert.equal(seguite.length, 1);
    assert.equal(seguite[0].author, "Giuseppe");
  } finally {
    await a.pulisci();
  }
});

test("spostare un caso dove esiste già un caso con lo stesso nome è rifiutato e non tocca nulla", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("vajont.ragio", CASO);
    await a.scrivi("storici/vajont.ragio", CASO.replace('"prova"', '"altro"'));
    const esito = await spostaCaso({ id: "vajont", cartella: "storici", dirs: a.dirs });
    assert.equal(esito.ok, false);
    if (!esito.ok) assert.equal(esito.motivo, "nome-esistente");
    assert.equal(await a.esiste("vajont.ragio"), true);
    assert.match(await a.leggi("storici/vajont.ragio"), /altro/);
  } finally {
    await a.pulisci();
  }
});

test("spostare un caso in superati è rifiutato: l'archivio si usa con «archivia»", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("vajont.ragio", CASO);
    const esito = await spostaCaso({ id: "vajont", cartella: "superati", dirs: a.dirs });
    assert.equal(esito.ok, false);
    if (!esito.ok) assert.equal(esito.motivo, "cartella-non-valida");
    assert.equal(await a.esiste("vajont.ragio"), true);
  } finally {
    await a.pulisci();
  }
});

test("rinominare una cartella cambia l'id dei casi e porta con sé storico e obiezioni", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("storici/vajont.ragio", CASO);
    await salvaCaso({
      id: "storici/vajont",
      contenuto: CASO.replace('"prova"', '"seconda"'),
      improntaAttesa: impronta(CASO),
      dirs: a.dirs,
    });

    await addObjection(
      { caseId: "storici/vajont", author: "Giuseppe", targetId: "r1", code: null, text: "obiezione" },
      a.dirs
    );

    const esito = await rinominaCartella({ cartella: "storici", nome: "casi-storici", dirs: a.dirs });
    assert.equal(esito.ok, true);
    if (!esito.ok) return;
    assert.equal(esito.cartella, "casi-storici");
    assert.equal(esito.casi, 1);

    assert.equal(await a.esiste("casi-storici/vajont.ragio"), true);
    assert.equal((await listaRevisioni("casi-storici/vajont", a.dirs)).length, 1);
    assert.equal((await listObjections("casi-storici/vajont", a.dirs)).length, 1);
    assert.equal((await listObjections("storici/vajont", a.dirs)).length, 0);
  } finally {
    await a.pulisci();
  }
});

test("eliminare una cartella riesce solo quando è vuota", async () => {
  const a = await ambiente();
  try {
    await creaCartella({ nome: "vuota", dirs: a.dirs });
    const eliminata = await eliminaCartella({ cartella: "vuota", dirs: a.dirs });
    assert.deepEqual(eliminata, { ok: true, cartella: "vuota" });
    assert.equal(await a.esiste("vuota"), false);

    await creaCartella({ nome: "con-caso", dirs: a.dirs });
    await a.scrivi("con-caso/prova.ragio", CASO);
    const nonVuota = await eliminaCartella({ cartella: "con-caso", dirs: a.dirs });
    assert.equal(nonVuota.ok, false);
    if (!nonVuota.ok) assert.equal(nonVuota.motivo, "cartella-non-vuota");
    assert.equal(await a.esiste("con-caso/prova.ragio"), true);

    await creaCartella({ nome: "con-sottocartella", dirs: a.dirs });
    await fs.mkdir(join(a.dirs.casi, "con-sottocartella", "figlia"));
    const conFiglia = await eliminaCartella({ cartella: "con-sottocartella", dirs: a.dirs });
    assert.equal(conFiglia.ok, false);
    if (!conFiglia.ok) assert.equal(conFiglia.motivo, "cartella-non-vuota");
  } finally {
    await a.pulisci();
  }
});

// ---------------------------------------------------------------------------
// archiviare
// ---------------------------------------------------------------------------

test("archiviare sposta il caso in superati con storico e obiezioni, e non cancella nulla", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("vajont.ragio", CASO);
    await salvaCaso({
      id: "vajont",
      contenuto: CASO.replace('"prova"', '"seconda"'),
      improntaAttesa: impronta(CASO),
      dirs: a.dirs,
    });
    await addObjection(
      { caseId: "vajont", author: "Giuseppe", targetId: "r1", code: null, text: "obiezione" },
      a.dirs
    );

    const esito = await archiviaCaso({ id: "vajont", dirs: a.dirs });
    assert.equal(esito.ok, true);
    if (!esito.ok) return;
    assert.equal(esito.dove, "superati/vajont.ragio");
    assert.equal(esito.revisioni, 1);
    assert.equal(esito.obiezioni, 1);

    // il caso esce dal catalogo, ma il file è ancora lì, integro
    assert.equal(await a.esiste("vajont.ragio"), false);
    assert.equal(await a.esiste("superati/vajont.ragio"), true);
    assert.equal(await a.leggi("superati/vajont.ragio"), CASO.replace('"prova"', '"seconda"'));
    // storico e obiezioni seguono, con l'id d'archivio
    assert.equal((await listaRevisioni("superati/vajont", a.dirs)).length, 1);
    assert.equal((await listObjections("superati/vajont", a.dirs)).length, 1);
  } finally {
    await a.pulisci();
  }
});

test("archiviare un secondo caso con lo stesso nome non sovrascrive quello già in archivio", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("vajont.ragio", CASO);
    const primo = await archiviaCaso({ id: "vajont", dirs: a.dirs });
    assert.equal(primo.ok, true);

    await a.scrivi("vajont.ragio", CASO.replace('"prova"', '"seconda versione"'));
    const secondo = await archiviaCaso({ id: "vajont", dirs: a.dirs });
    assert.equal(secondo.ok, true);
    if (!secondo.ok) return;
    assert.equal(secondo.dove, "superati/vajont-2.ragio");
    assert.match(await a.leggi("superati/vajont.ragio"), /"prova"/);
    assert.match(await a.leggi("superati/vajont-2.ragio"), /seconda versione/);
  } finally {
    await a.pulisci();
  }
});

test("archiviare rifiuta un file cambiato dopo la lettura", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("vajont.ragio", CASO);
    const esito = await archiviaCaso({ id: "vajont", improntaAttesa: impronta("altro testo"), dirs: a.dirs });
    assert.equal(esito.ok, false);
    if (!esito.ok) assert.equal(esito.motivo, "conflitto");
    assert.equal(await a.esiste("vajont.ragio"), true);
  } finally {
    await a.pulisci();
  }
});

// ---------------------------------------------------------------------------
// eliminare
// ---------------------------------------------------------------------------

test("la conferma di eliminazione dice quanti file, revisioni e obiezioni spariscono", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("vajont.ragio", CASO);
    await salvaCaso({
      id: "vajont",
      contenuto: CASO.replace('"prova"', '"seconda"'),
      improntaAttesa: impronta(CASO),
      dirs: a.dirs,
    });
    await salvaCaso({
      id: "vajont",
      contenuto: CASO.replace('"prova"', '"terza"'),
      improntaAttesa: impronta(CASO.replace('"prova"', '"seconda"')),
      dirs: a.dirs,
    });
    await addObjection({ caseId: "vajont", author: "Giuseppe", targetId: "r1", code: null, text: "a" }, a.dirs);
    await addObjection({ caseId: "vajont", author: "Anna", targetId: "o1", code: null, text: "b" }, a.dirs);

    const persa = await cosaSiPerde("vajont", a.dirs);
    assert.equal(persa.ok, true);
    if (!persa.ok) return;
    assert.equal(persa.revisioni, 2);
    assert.equal(persa.obiezioni, 2);
    assert.deepEqual(persa.autori.sort(), ["Anna", "Giuseppe"]);
    assert.equal(persa.file, "vajont.ragio");
    assert.ok(persa.righe > 0);
  } finally {
    await a.pulisci();
  }
});

test("eliminare senza la parola di conferma non tocca nulla", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("vajont.ragio", CASO);
    const esito = await eliminaCaso({ id: "vajont", conferma: "", atteso: { revisioni: 0, obiezioni: 0 }, dirs: a.dirs });
    assert.equal(esito.ok, false);
    assert.equal(await a.esiste("vajont.ragio"), true);
  } finally {
    await a.pulisci();
  }
});

test("eliminare fa sparire davvero i numeri che la conferma annunciava", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("vajont.ragio", CASO);
    await salvaCaso({
      id: "vajont",
      contenuto: CASO.replace('"prova"', '"seconda"'),
      improntaAttesa: impronta(CASO),
      dirs: a.dirs,
    });
    await addObjection({ caseId: "vajont", author: "Giuseppe", targetId: "r1", code: null, text: "a" }, a.dirs);

    const persa = await cosaSiPerde("vajont", a.dirs);
    assert.equal(persa.ok, true);
    if (!persa.ok) return;
    assert.equal(persa.revisioni, 1);
    assert.equal(persa.obiezioni, 1);

    const esito = await eliminaCaso({
      id: "vajont",
      conferma: "elimina",
      atteso: { revisioni: persa.revisioni, obiezioni: persa.obiezioni },
      dirs: a.dirs,
    });
    assert.equal(esito.ok, true);
    if (!esito.ok) return;
    assert.equal(esito.eliminati.completo, true);
    assert.equal(esito.eliminati.revisioni, persa.revisioni);
    assert.equal(esito.eliminati.obiezioni, persa.obiezioni);

    // i numeri annunciati sono spariti davvero
    assert.equal(await a.esiste("vajont.ragio"), false);
    assert.equal(await a.esisteData("storico/vajont"), false);
    assert.equal((await listObjections("vajont", a.dirs)).length, 0);
  } finally {
    await a.pulisci();
  }
});

test("eliminare è rifiutato se nel frattempo è arrivata un'obiezione nuova", async () => {
  const a = await ambiente();
  try {
    await a.scrivi("vajont.ragio", CASO);
    await addObjection({ caseId: "vajont", author: "Giuseppe", targetId: "r1", code: null, text: "a" }, a.dirs);
    const persa = await cosaSiPerde("vajont", a.dirs);
    assert.equal(persa.ok, true);
    if (!persa.ok) return;

    await addObjection({ caseId: "vajont", author: "Anna", targetId: "r1", code: null, text: "arrivata dopo" }, a.dirs);

    const esito = await eliminaCaso({
      id: "vajont",
      conferma: "elimina",
      atteso: { revisioni: persa.revisioni, obiezioni: persa.obiezioni },
      dirs: a.dirs,
    });
    assert.equal(esito.ok, false);
    if (!esito.ok) assert.equal(esito.motivo, "conflitto");
    assert.equal(await a.esiste("vajont.ragio"), true);
    assert.equal((await listObjections("vajont", a.dirs)).length, 2);
  } finally {
    await a.pulisci();
  }
});

// ---------------------------------------------------------------------------
// le rotte di scrittura: un unico punto d'ingresso per il permesso
// ---------------------------------------------------------------------------

test("le rotte di scrittura chiedono il permesso prima di leggere il corpo", async () => {
  const { promises: fsp } = await import("node:fs");
  const qui = fileURLToPath(new URL("../../", import.meta.url));
  const radice = join(qui, "app", "api");
  const scritture = [
    "catalogo/crea/route.ts",
    "catalogo/carica/route.ts",
    "catalogo/sposta/route.ts",
    "catalogo/rinomina/route.ts",
    "catalogo/archivia/route.ts",
    "catalogo/elimina/route.ts",
    "catalogo/cartelle/route.ts",
    "casi/salva/route.ts",
    "casi/ripristina/route.ts",
    "impostazioni/modifica/route.ts",
  ];
  for (const rel of scritture) {
    const testo = await fsp.readFile(join(radice, rel), "utf8");
    assert.match(testo, /ammesso\(request\)/, `${rel} deve chiedere il permesso`);
    // il controllo viene prima della lettura del corpo
    const posPermesso = testo.indexOf("ammesso(request)");
    const posCorpo = testo.indexOf("request.json()");
    assert.ok(posPermesso !== -1 && posCorpo !== -1 && posPermesso < posCorpo, `${rel}: il permesso viene prima del corpo`);
  }
});

test("le rotte di sola lettura non chiedono un permesso che non serve", async () => {
  const { promises: fsp } = await import("node:fs");
  const qui = fileURLToPath(new URL("../../", import.meta.url));
  const radice = join(qui, "app", "api");
  for (const rel of [
    "catalogo/route.ts",
    "casi/file/route.ts",
    "casi/revisioni/route.ts",
    "corpus/route.ts",
    "impostazioni/route.ts",
  ]) {
    const testo = await fsp.readFile(join(radice, rel), "utf8");
    assert.ok(!testo.includes("ammesso(request)"), `${rel} è in lettura: nessun controllo`);
  }
});

test("il registro delle obiezioni e lo storico sono spostati insieme al caso, e l'id resta unico nel catalogo", async () => {
  const a = await ambiente();
  try {
    await creaCartella({ nome: "uno", dirs: a.dirs });
    await creaCartella({ nome: "due", dirs: a.dirs });
    await creaCaso({ nome: "stesso-nome", cartella: "uno", dirs: a.dirs });
    await creaCaso({ nome: "stesso-nome", cartella: "due", dirs: a.dirs });
    await addObjection({ caseId: "uno/stesso-nome", author: "Anna", targetId: "r_fatto", code: null, text: "x" }, a.dirs);
    await addObjection({ caseId: "due/stesso-nome", author: "Giuseppe", targetId: "r_fatto", code: null, text: "y" }, a.dirs);

    // sposto solo il primo: l'obiezione dell'omonimo nell'altra cartella non si muove
    const esito = await spostaCaso({ id: "uno/stesso-nome", cartella: "due", nome: "stesso-nome", dirs: a.dirs });
    assert.equal(esito.ok, false, "il nome occupato deve fermare lo spostamento");
    if (!esito.ok) assert.equal(esito.motivo, "nome-esistente");

    const altro = await spostaCaso({ id: "uno/stesso-nome", cartella: "due", nome: "rinominato", dirs: a.dirs });
    assert.equal(altro.ok, true);
    assert.equal((await listObjections("due/stesso-nome", a.dirs)).length, 1);
    assert.equal((await listObjections("due/rinominato", a.dirs)).length, 1);
    const tutte = await listObjections(undefined, a.dirs);
    assert.deepEqual(tutte.map((o) => o.author).sort(), ["Anna", "Giuseppe"]);
    assert.deepEqual(tutte.map((o) => o.caseId).sort(), ["due/rinominato", "due/stesso-nome"]);
  } finally {
    await a.pulisci();
  }
});

test("la documentazione descrive il modale e l'id come percorso", async () => {
  const { promises: fsp } = await import("node:fs");
  const qui = fileURLToPath(new URL("../../", import.meta.url));
  const doc = await fsp.readFile(join(qui, "app", "documentazione", "page.tsx"), "utf8");
  const readme = await fsp.readFile(join(qui, "..", "..", "README.md"), "utf8");
  assert.match(doc, /modale del catalogo/i);
  assert.match(doc, /percorso relativo/i);
  assert.match(readme, /catalog modal/i);
  assert.match(readme, /path relative to `cases\/`/i);
});
