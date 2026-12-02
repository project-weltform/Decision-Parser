// Test del parser, dei messaggi d'errore e del round-trip.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse, stripComments } from "../parse.js";
import { print } from "../print.js";
import { NATURA_DIMENSIONE, type Natura, type Ragionamento } from "../model.js";

const CASO = new URL("../../../../cases/decisioni/infrastrutture/vajont-1963.ragio", import.meta.url);

const MINIMO = `ragionamento "prova"
caso "un caso"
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

test("commenti rimossi senza toccare le stringhe", () => {
  const src = `# commento in testa\nelemento e1 :: entita\n  dice "un # non è un commento"\n`;
  const out = stripComments(src);
  assert.ok(!out.includes("commento in testa"));
  assert.ok(out.includes("un # non è un commento"));
  assert.equal(out.split("\n").length, src.split("\n").length);
});

test("parsing di un documento minimo", () => {
  const r = parse(MINIMO);
  assert.ok(r.ok);
  assert.equal(r.ragionamento.titolo, "prova");
  assert.equal(r.ragionamento.elementi.length, 3);
  const r1 = r.ragionamento.elementi.find((e) => e.id === "r1");
  assert.equal(r1?.natura, "entita");
  assert.equal(r1?.fonte, "la fonte");
  assert.equal(r1?.fonteUrl, "https://example.org/a");
});

test("ogni elemento porta la riga in cui comincia", () => {
  const r = parse(MINIMO);
  assert.ok(r.ok);
  // «elemento r1» è la sesta riga (1-based)
  assert.equal(r.ragionamento.elementi[0].line, 6);
});

test("ogni natura è riconosciuta e finisce nella dimensione giusta", () => {
  const attese: Array<[Natura, string]> = [
    ["entita", "reality"],
    ["relazione", "reality"],
    ["assunzione", "reality"],
    ["condizione", "context"],
    ["perimetro", "context"],
    ["scenario", "scenario"],
    ["criticita", "problem"],
    ["obiettivo", "problem"],
    ["vincolo", "problem"],
    ["alternativa", "decision"],
    ["conseguenza", "decision"],
  ];
  for (const [natura, dimensione] of attese) {
    const r = parse(`elemento e :: ${natura}\n  dice "x"\n`);
    assert.ok(r.ok, `natura ${natura} non riconosciuta`);
    assert.equal(r.ragionamento.elementi[0].natura, natura);
    assert.equal(r.ragionamento.elementi[0].dimensione, dimensione);
    assert.equal(NATURA_DIMENSIONE[natura], dimensione);
  }
});

test("una natura inventata è rifiutata con un messaggio in italiano", () => {
  const r = parse(`elemento e :: opinione\n  dice "x"\n`);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.match(r.errore.message, /riga 1/);
  assert.match(r.errore.message, /natura «opinione» non esiste/);
  assert.match(r.errore.message, /entita, relazione, assunzione/);
});

test("«dipende da» è riconosciuto come campo singolo, con più riferimenti", () => {
  const r = parse(`elemento e :: alternativa\n  dice "x"\n  dipende da a, b, c\n`);
  assert.ok(r.ok);
  assert.deepEqual(r.ragionamento.elementi[0].dipendeDa, ["a", "b", "c"]);
});

test("il grado di sostegno di uno scenario è letto", () => {
  const r = parse(`elemento s :: scenario\n  dice "x"\n  sostegno plausibile\n`);
  assert.ok(r.ok);
  assert.equal(r.ragionamento.elementi[0].sostegno, "plausibile");
});

test("un grado di sostegno inventato produce un messaggio comprensibile", () => {
  const r = parse(`elemento s :: scenario\n  dice "x"\n  sostegno forse\n`);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.errore.line, 3);
  assert.match(r.errore.message, /sostegno/);
});

test("un campo di un'altra natura non ferma il parsing ma è registrato", () => {
  const r = parse(`elemento o :: obiettivo\n  dice "x"\n  valuta a1\n`);
  assert.ok(r.ok);
  assert.deepEqual(r.ragionamento.elementi[0].campiAnomali, ["valuta"]);
  assert.deepEqual(r.ragionamento.elementi[0].valuta, []);
});

test("url con @ e protocollo", () => {
  const r = parse(`documento d1: "titolo" @ https://example.org/x\n`);
  assert.ok(r.ok);
  assert.equal(r.ragionamento.documenti[0].url, "https://example.org/x");
});

test("virgolette e barre rovesce sopravvivono", () => {
  const r = parse(`elemento e :: entita\n  dice "disse \\"basta\\" e uscì"\n`);
  assert.ok(r.ok);
  assert.equal(r.ragionamento.elementi[0].testo, 'disse "basta" e uscì');
});

const roundTrip = (rag: Ragionamento) => {
  const once = print(rag);
  const r = parse(once);
  assert.ok(r.ok, "il testo stampato non si rilegge");
  const twice = print(r.ragionamento);
  assert.equal(twice, once, "il round-trip non è stabile al secondo giro");
  return { once, normalized: r.ragionamento };
};

test("round-trip stabile sul caso storico", () => {
  const src = readFileSync(CASO, "utf8");
  const r = parse(src);
  assert.ok(r.ok);
  const { normalized } = roundTrip(r.ragionamento);
  assert.deepEqual(
    normalized.elementi.map((e) => e.id),
    r.ragionamento.elementi.map((e) => e.id)
  );
  assert.deepEqual(
    normalized.interessati.map((i) => i.id),
    r.ragionamento.interessati.map((i) => i.id)
  );
  assert.deepEqual(
    normalized.elementi.map((e) => e.dipendeDa),
    r.ragionamento.elementi.map((e) => e.dipendeDa)
  );
});

test("il printer mette le dimensioni nell'ordine del modello, non quello d'ingresso", () => {
  const src = `elemento d1 :: alternativa
  dice "scelta"
  adottata
elemento r1 :: entita
  dice "fatto"
  fonte "f"
`;
  const r = parse(src);
  assert.ok(r.ok);
  const testo = print(r.ragionamento);
  assert.ok(testo.indexOf("r1") < testo.indexOf("d1"), testo);
});

test("round-trip su un documento con ogni campo", () => {
  const src = `ragionamento "t"
caso "c"
decisore d: "D"
interessato a: "A"
interessato b: "B"
documento doc: "Doc" @ https://x.org/d
elemento e1 :: entita
  dice "testo"
  fonte "fonte" @ https://x.org/d
  dipende da e2
  cambiato "qualcosa è cambiato"
  tocca a, b
  obietta e2
  replica "risposta"
elemento e2 :: assunzione
  dice "x"
  allineato
elemento s1 :: scenario
  dice "s"
  sostegno speculativa
elemento a1 :: alternativa
  dice "alt"
  scartata "motivo"
  valuta o1
  dipende da s1
elemento o1 :: obiettivo
  dice "fine"
elemento k1 :: conseguenza
  dice "effetto"
  di a1
`;
  const r = parse(src);
  assert.ok(r.ok);
  roundTrip(r.ragionamento);
});

test("un file vuoto non è un errore di sintassi ma produce un modello vuoto", () => {
  const r = parse("");
  assert.ok(r.ok);
  assert.equal(r.ragionamento.elementi.length, 0);
  assert.equal(r.ragionamento.titolo, null);
});

// --- messaggi d'errore comprensibili ---

test("campo scritto male: l'errore nomina la riga e propone il campo giusto", () => {
  const src = `elemento e1 :: alternativa
  dice "x"
  valutta o1
`;
  const r = parse(src);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.errore.line, 3);
  assert.match(r.errore.message, /riga 3/);
  assert.match(r.errore.message, /«valutta» non esiste in un elemento/);
  assert.ok(r.errore.hint?.includes("valuta"), JSON.stringify(r.errore));
});

test("il campo «dipende da» è suggerito quando si scrive «dipende» senza «da»", () => {
  const r = parse(`elemento e :: alternativa\n  dice "x"\n  dipend e1\n`);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.ok(r.errore.hint?.includes("dipende da"), JSON.stringify(r.errore));
});

test("un campo che esiste altrove ma non per questa natura non ferma il parser: lo segnala il validatore", () => {
  // Scelta di progetto: il parser conosce i campi del linguaggio, non la natura
  // dell'elemento (la legge dopo). Un campo fuori posto viene letto, scartato e
  // denunciato dal validatore come «campo_non_ammesso», invece di produrre un
  // errore criptico alla riga.
  const r = parse(`elemento e1 :: entita\n  dice "x"\n  scartata "no"\n`);
  assert.ok(r.ok);
  assert.deepEqual(r.ragionamento.elementi[0].campiAnomali, ["scartata"]);
});

test("un campo davvero inesistente è rifiutato con l'elenco dei campi giusti", () => {
  const r = parse(`elemento e1 :: entita\n  dice "x"\n  inventato "no"\n`);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.match(r.errore.message, /non esiste in un elemento/);
  assert.match(r.errore.message, /dipende da/);
});

test("parola di primo livello sconosciuta: elenca le righe possibili", () => {
  const r = parse(`elemento1 e1 :: entita\n  dice "x"\n`);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.match(r.errore.message, /non è un elemento del linguaggio/);
  assert.ok(r.errore.hint?.includes("elemento"), JSON.stringify(r.errore));
});

test("elemento senza :: riceve una spiegazione mirata", () => {
  const r = parse(`elemento e1 entita\n  dice "x"\n`);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.match(r.errore.message, /riga 1/);
  assert.ok(r.errore.hint?.includes("::"));
});

test("stringa non chiusa: errore alla riga giusta", () => {
  const r = parse(`elemento e1 :: entita\n  dice "non chiusa\n`);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.errore.line, 2);
});

test("il messaggio non espone il lessico interno del parser", () => {
  const r = parse(`elemento :: entita\n`);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.ok(!/Expected|IDENT|char \d/.test(r.errore.message), r.errore.message);
});
