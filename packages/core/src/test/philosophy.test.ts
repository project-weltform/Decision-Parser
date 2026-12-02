import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePhilosophy } from "../parse-philosophy.js";
import { parse } from "../parse.js";
import { print } from "../print.js";
import { validate } from "../validator.js";
import { analyzePhilosophy } from "../analyze-philosophy.js";

const SAMPLE = new URL("../../../../cases/utilitarismo-classico.ragio", import.meta.url);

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
          tipo: "risponde_a",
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
