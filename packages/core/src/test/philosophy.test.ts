import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePhilosophy } from "../parse-philosophy.js";
import { parse } from "../parse.js";
import { print } from "../print.js";
import { validate } from "../validator.js";
import { analyzePhilosophy } from "../analyze-philosophy.js";

const SAMPLE = new URL("../../../../cases/utilitarismo-classico.ragio", import.meta.url);
const GNWT = new URL("../../../../cases/spazio-lavoro-neuronale-globale.ragio", import.meta.url);
const IIT = new URL("../../../../cases/informazione-integrata-iit.ragio", import.meta.url);

const MINIMO = `filosofia "Prova"
ambito "Etica normativa"
elemento tesi :: tesi
  dice "La tesi di prova."
  natura normativa
elemento premessa :: premessa
  dice "Una premessa."
relazione sostiene argomento -> tesi
elemento argomento :: argomento
  dice "Un argomento."
relazione premessa_di premessa -> argomento
`;

test("parsa documento filosofico ed espone relazioni tipizzate", () => {
  const parsed = parsePhilosophy(MINIMO);
  assert.ok(parsed.ok);
  assert.equal(parsed.filosofia.title, "Prova");
  assert.equal(parsed.filosofia.scope, "Etica normativa");
  assert.equal(parsed.filosofia.elements.find((e) => e.id === "tesi")?.assertionKind, "normativa");
  assert.deepEqual(
    parsed.filosofia.relations.map(({ kind, from, to }) => ({ kind, from, to })),
    [
      { kind: "sostiene", from: "argomento", to: "tesi" },
      { kind: "premessa_di", from: "premessa", to: "argomento" },
    ]
  );
  assert.deepEqual(parsed.avvisi, []);
});

test("conserva più fonti e interpreta i commenti fuori dalle stringhe", () => {
  const parsed = parsePhilosophy(`filosofia "Teoria # 1"
elemento tesi :: tesi # nota
  dice "testo # letterale"
  fonte "Fonte senza URL"
  fonte "Fonte online" @ https://example.org/ref
`);
  assert.ok(parsed.ok);
  const tesi = parsed.filosofia.elements[0];
  assert.equal(tesi.text, "testo # letterale");
  assert.deepEqual(tesi.sources, [
    { title: "Fonte senza URL", url: null },
    { title: "Fonte online", url: "https://example.org/ref" },
  ]);
});

test("segnala riferimenti a elementi non dichiarati", () => {
  const parsed = parsePhilosophy(`filosofia "Prova"
relazione sostiene a -> b
`);
  assert.ok(parsed.ok);
  assert.equal(parsed.filosofia.relations.length, 0);
  assert.equal(parsed.avvisi[0]?.code, "riferimento_inesistente");
  assert.match(parsed.avvisi[0]?.message ?? "", /a, b/);
});

test("rifiuta una relazione o un tipo di elemento non riconosciuto", () => {
  const badRelation = parsePhilosophy(`filosofia "Prova"
relazione prova a -> b
`);
  assert.equal(badRelation.ok, false);
  if (!badRelation.ok) assert.equal(badRelation.errore.line, 2);

  const badElement = parsePhilosophy(`filosofia "Prova"
elemento x :: opinione
`);
  assert.equal(badElement.ok, false);
});

test("la relazione affronta è riconosciuta e conservata", () => {
  const parsed = parsePhilosophy(`filosofia "Prova"
elemento risposta :: risposta
elemento caso_prova :: caso
relazione affronta risposta -> caso_prova
`);
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.filosofia.relations.map(({ kind, from, to }) => ({ kind, from, to })), [
    { kind: "affronta", from: "risposta", to: "caso_prova" },
  ]);
});

test("il prototipo dell'utilitarismo copre contesto, realtà, scenari e argomenti", () => {
  const parsed = parsePhilosophy(readFileSync(SAMPLE, "utf8"));
  assert.ok(parsed.ok);
  assert.equal(parsed.filosofia.title, "Utilitarismo classico degli atti");
  assert.ok(parsed.filosofia.elements.some((e) => e.kind === "contesto"));
  assert.ok(parsed.filosofia.elements.some((e) => e.kind === "fatto"));
  assert.ok(parsed.filosofia.elements.some((e) => e.kind === "scenario"));
  assert.ok(parsed.filosofia.elements.some((e) => e.kind === "assunzione"));
  assert.ok(parsed.filosofia.elements.some((e) => e.kind === "obiezione"));
  assert.ok(parsed.filosofia.relations.some((r) => r.kind === "mette_alla_prova"));
  assert.deepEqual(parsed.avvisi, []);
});

test("la ricostruzione GNWT parsa, conserva le relazioni e rende visibili i test contemporanei", () => {
  const source = readFileSync(GNWT, "utf8");
  const parsed = parse(source);
  assert.ok(parsed.ok);
  assert.equal(parsed.ragionamento.titolo, "Spazio di lavoro neuronale globale (GNWT)");
  assert.equal(parsed.ragionamento.profilo, "filosofia");
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "obiezione_previsioni"));
  assert.ok(parsed.ragionamento.relazioniFilosofiche?.some(
    (relation) => relation.tipo === "mette_alla_prova" && relation.da === "caso_test_avversariale"
  ));
  assert.deepEqual(parsed.avvisi, []);
  assert.deepEqual(
    analyzePhilosophy(parsed.ragionamento).map((finding) => finding.code),
    ["obiezione_senza_risposta"]
  );

  const risposta = {
    ...parsed.ragionamento.elementi.find((element) => element.id === "argomento_accesso")!,
    id: "risposta_gnwt",
    natura: "risposta" as const,
  };
  const conRispostaSenzaCollegamento = {
    ...parsed.ragionamento,
    elementi: [...parsed.ragionamento.elementi, risposta],
  };
  assert.deepEqual(
    analyzePhilosophy(conRispostaSenzaCollegamento).map((finding) => finding.code),
    ["obiezione_senza_risposta"]
  );
  assert.deepEqual(
    analyzePhilosophy({
      ...conRispostaSenzaCollegamento,
      relazioniFilosofiche: [
        ...(parsed.ragionamento.relazioniFilosofiche ?? []),
        { tipo: "risponde_a", da: "risposta_gnwt", a: "tesi_gnwt", line: 1 },
      ],
    }).map((finding) => finding.code),
    ["obiezione_senza_risposta"]
  );
  const conRispostaAllObiezione = {
    ...conRispostaSenzaCollegamento,
    relazioniFilosofiche: [
      ...(parsed.ragionamento.relazioniFilosofiche ?? []),
      { tipo: "risponde_a" as const, da: "risposta_gnwt", a: "obiezione_previsioni", line: 1 },
    ],
  };
  assert.deepEqual(
    analyzePhilosophy(conRispostaAllObiezione).map((finding) => finding.code),
    ["copertura_risposta_non_dichiarata", "copertura_risposta_non_dichiarata"]
  );
  assert.deepEqual(
    analyzePhilosophy({
      ...conRispostaAllObiezione,
      relazioniFilosofiche: [
        ...(conRispostaAllObiezione.relazioniFilosofiche ?? []),
        { tipo: "affronta" as const, da: "risposta_gnwt", a: "caso_test_avversariale", line: 1 },
        { tipo: "affronta" as const, da: "risposta_gnwt", a: "caso_blindsight", line: 1 },
      ],
    }),
    []
  );

  const roundTrip = parse(print(parsed.ragionamento));
  assert.ok(roundTrip.ok);
  assert.equal(roundTrip.ragionamento.relazioniFilosofiche?.length, parsed.ragionamento.relazioniFilosofiche?.length);
});

test("la ricostruzione IIT distingue tesi, assunzioni e sfida empirica attuale", () => {
  const parsed = parse(readFileSync(IIT, "utf8"));
  assert.ok(parsed.ok);
  assert.equal(parsed.ragionamento.titolo, "Teoria dell'informazione integrata (IIT 4.0)");
  assert.equal(parsed.ragionamento.profilo, "filosofia");
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "assunzione_fenomenica"));
  assert.ok(parsed.ragionamento.relazioniFilosofiche?.some(
    (relation) => relation.tipo === "mette_alla_prova" && relation.da === "caso_test_avversariale"
  ));
  assert.deepEqual(parsed.avvisi, []);
  assert.deepEqual(
    analyzePhilosophy(parsed.ragionamento).map((finding) => finding.code),
    ["obiezione_senza_risposta"]
  );
  const roundTrip = parse(print(parsed.ragionamento));
  assert.ok(roundTrip.ok);
  assert.equal(
    roundTrip.ragionamento.relazioniFilosofiche?.length,
    parsed.ragionamento.relazioniFilosofiche?.length
  );
});

test("il profilo filosofico usa il parser, printer e IDE model comuni", () => {
  const source = readFileSync(SAMPLE, "utf8");
  const parsed = parse(source);
  assert.ok(parsed.ok);
  assert.equal(parsed.ragionamento.profilo, "filosofia");
  assert.equal(parsed.ragionamento.elementi.find((e) => e.id === "tesi_massimizzazione")?.natura, "tesi");
  assert.equal(parsed.ragionamento.relazioniFilosofiche?.length, 15);
  assert.deepEqual(validate(parsed.ragionamento), {
    lacune: [],
    fallacie: [],
    difetti: [],
    sospetti: [],
    stantii: [],
    conteggi: {},
  });

  const roundTrip = parse(print(parsed.ragionamento));
  assert.ok(roundTrip.ok);
  assert.equal(roundTrip.ragionamento.profilo, "filosofia");
  assert.equal(roundTrip.ragionamento.relazioniFilosofiche?.length, 15);
  assert.deepEqual(roundTrip.ragionamento.elementi.map((e) => [e.id, e.natura, e.testo]), parsed.ragionamento.elementi.map((e) => [e.id, e.natura, e.testo]));
});

test("l'analisi filosofica segnala lacune del grafo senza giudicare il contenuto", () => {
  const parsed = parse(readFileSync(SAMPLE, "utf8"));
  assert.ok(parsed.ok);
  assert.deepEqual(
    analyzePhilosophy(parsed.ragionamento).map((finding) => finding.code),
    ["copertura_risposta_non_dichiarata"]
  );
  assert.deepEqual(
    analyzePhilosophy({
      ...parsed.ragionamento,
      relazioniFilosofiche: [
        ...(parsed.ragionamento.relazioniFilosofiche ?? []),
        {
          tipo: "affronta",
          da: "risposta_effetti_indiretti",
          a: "caso_sacrificio",
          line: 1,
        },
      ],
    }),
    []
  );
  assert.deepEqual(
    analyzePhilosophy({
      ...parsed.ragionamento,
      relazioniFilosofiche: parsed.ragionamento.relazioniFilosofiche?.filter(
        (relation) => relation.tipo !== "premessa_di"
      ),
    }).map((finding) => finding.code),
    [
      "argomento_senza_premesse",
      "assunzione_non_integrata",
      "copertura_risposta_non_dichiarata",
    ]
  );
  assert.deepEqual(analyzePhilosophy({ ...parsed.ragionamento, profilo: undefined }), []);
});
