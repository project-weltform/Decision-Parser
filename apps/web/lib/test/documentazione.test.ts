// Il test che lega il validatore alla documentazione.
//
// La documentazione consultabile non è un testo scritto a mano accanto al
// codice: l'elenco dei reperti lo legge dal validatore. Questo test sorveglia
// proprio quel legame — se il validatore guadagna un codice che nessuno ha
// spiegato, qui si rompe; se qualcuno spiega un codice che il validatore non
// produce più, si rompe anche quello.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALL_DEFECT_CODES,
  ALL_FALLACY_CODES,
  ALL_GAP_CODES,
  ALL_STALE_CODES,
  ALL_SUSPECT_CODES,
  CAMPI_PER_NATURA,
  NATURE,
  findingTitle,
  findingWhy,
  type FindingCode,
} from "@ragio/core";
import {
  CAMPI,
  KIND_DESCRIZIONE,
  KIND_LABEL,
  LIMITI,
  NATURA_SPIEGA,
  ORDINE_KIND,
  REGISTRO_REPERTI,
  campiLeggibili,
  repertoDoc,
  type CampoDoc,
} from "../documentazione.ts";

const TUTTI: FindingCode[] = [
  ...ALL_GAP_CODES,
  ...ALL_FALLACY_CODES,
  ...ALL_DEFECT_CODES,
  ...ALL_SUSPECT_CODES,
  ...ALL_STALE_CODES,
];

test("ogni codice del validatore è documentato", () => {
  const documentati = new Set(REGISTRO_REPERTI.map((r) => r.code));
  const mancanti = TUTTI.filter((c) => !documentati.has(c));
  assert.deepEqual(
    mancanti,
    [],
    `il validatore produce codici che la documentazione non spiega: ${mancanti.join(", ")}`
  );
});

test("la documentazione non inventa codici che il validatore non produce", () => {
  const veri = new Set<string>(TUTTI);
  const inventati = REGISTRO_REPERTI.map((r) => r.code).filter((c) => !veri.has(c));
  assert.deepEqual(inventati, [], `la documentazione parla di codici inesistenti: ${inventati.join(", ")}`);
});

test("nessun codice è documentato due volte", () => {
  const visti = new Set<string>();
  for (const r of REGISTRO_REPERTI) {
    assert.ok(!visti.has(r.code), `codice ripetuto nel registro: ${r.code}`);
    visti.add(r.code);
  }
  assert.equal(REGISTRO_REPERTI.length, TUTTI.length);
});

test("ogni reperto documentato ha titolo, motivo e istruzione, e li prende dal validatore", () => {
  for (const r of REGISTRO_REPERTI) {
    assert.equal(r.titolo, findingTitle(r.code), `titolo slegato dal validatore per ${r.code}`);
    assert.equal(r.perche, findingWhy(r.code), `spiegazione slegata dal validatore per ${r.code}`);
    assert.ok(r.titolo.length > 0, `titolo vuoto per ${r.code}`);
    assert.ok(r.perche.length > 40, `spiegazione troppo corta per ${r.code}`);
    assert.ok(r.cosaFare.length > 40, `«che cosa fare» troppo corto per ${r.code}`);
  }
});

test("ogni reperto ricade in una famiglia dichiarata della documentazione", () => {
  for (const r of REGISTRO_REPERTI) {
    assert.ok(ORDINE_KIND.includes(r.kind), `famiglia sconosciuta per ${r.code}: ${r.kind}`);
    assert.ok(KIND_LABEL[r.kind], `famiglia senza etichetta: ${r.kind}`);
    assert.ok(KIND_DESCRIZIONE[r.kind].length > 20, `famiglia senza descrizione: ${r.kind}`);
  }
  // e ogni famiglia dichiarata deve avere almeno un reperto
  for (const kind of ORDINE_KIND) {
    assert.ok(
      REGISTRO_REPERTI.some((r) => r.kind === kind),
      `la documentazione dichiara la famiglia ${kind} ma nessun reperto vi appartiene`
    );
  }
});

test("repertoDoc trova per codice ciò che il registro contiene", () => {
  for (const code of TUTTI) {
    const r = repertoDoc(code);
    assert.ok(r, `repertoDoc non trova ${code}`);
    assert.equal(r!.code, code);
  }
  assert.equal(repertoDoc("codice_che_non_esiste"), undefined);
});

test("i campi documentati coprono tutti i campi ammessi dal modello", () => {
  // «dice» è ammesso da ogni natura senza comparire in CAMPI_PER_NATURA: il
  // parser lo tratta a parte (è il contenuto, non un attributo). Il test lo
  // tiene fuori dal confronto e lo verifica subito dopo.
  const ammessi = new Set<string>();
  for (const n of NATURE) for (const c of CAMPI_PER_NATURA[n]) ammessi.add(c);
  const documentati = new Set(CAMPI.map((c) => c.chiave));
  const mancanti = [...ammessi].filter((c) => !documentati.has(c));
  assert.deepEqual(mancanti, [], `campi ammessi dal modello e non documentati: ${mancanti.join(", ")}`);
  const inventati = [...documentati].filter((c) => c !== "dice" && !ammessi.has(c));
  assert.deepEqual(inventati, [], `campi documentati e non ammessi dal modello: ${inventati.join(", ")}`);
  assert.ok(documentati.has("dice"), "«dice» va documentato: è il contenuto di ogni elemento");
});

test("ogni campo documentato ha forma, spiegazione, e «dice» è fra loro", () => {
  assert.ok(CAMPI.some((c) => c.chiave === "dice"));
  for (const c of CAMPI as CampoDoc[]) {
    assert.ok(c.forma.length > 0, `campo ${c.chiave} senza forma`);
    assert.ok(c.spiega.length > 30, `campo ${c.chiave} senza spiegazione`);
  }
});

test("ogni natura ha una spiegazione e la sua lista di campi", () => {
  for (const n of NATURE) {
    assert.ok(NATURA_SPIEGA[n] && NATURA_SPIEGA[n].length > 20, `natura ${n} senza spiegazione`);
    const campi = campiLeggibili(n);
    assert.ok(campi.includes("dice"), `la lista dei campi di ${n} non contempla «dice»`);
    assert.ok(campi.length >= CAMPI_PER_NATURA[n].length);
  }
});

test("i limiti dichiarati non sono un elenco vuoto o finto", () => {
  assert.ok(LIMITI.length >= 5, "i limiti dichiarati sono troppo pochi per uno strumento di ricerca");
  for (const l of LIMITI) {
    assert.ok(l.titolo.length > 5, "limite senza titolo");
    assert.ok(l.testo.length > 80, `limite troppo corto: ${l.titolo}`);
  }
});
