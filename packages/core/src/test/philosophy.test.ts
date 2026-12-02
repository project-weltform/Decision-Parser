import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePhilosophy } from "../parse-philosophy.js";
import { parse } from "../parse.js";
import { print } from "../print.js";
import { validate } from "../validator.js";
import { analyzePhilosophy } from "../analyze-philosophy.js";

const SAMPLE = new URL("../../../../cases/filosofia/etica/utilitarismo-classico.ragio", import.meta.url);
const GNWT = new URL("../../../../cases/filosofia/mente/spazio-lavoro-neuronale-globale.ragio", import.meta.url);
const IIT = new URL("../../../../cases/filosofia/mente/informazione-integrata-iit.ragio", import.meta.url);
const CRITICAL_THEORY = new URL("../../../../cases/filosofia/politica/teoria-critica-contemporanea.ragio", import.meta.url);
const TRANSHUMANISM = new URL("../../../../cases/filosofia/tecnologia/transumanesimo.ragio", import.meta.url);
const STRUCTURAL_REALISM = new URL("../../../../cases/filosofia/metafisica/realismo-strutturale.ragio", import.meta.url);
const PHENOMENOLOGY = new URL("../../../../cases/filosofia/esperienza/fenomenologia.ragio", import.meta.url);
const STOICISM = new URL("../../../../cases/filosofia/etica/stoicismo.ragio", import.meta.url);
const CARE_ETHICS = new URL("../../../../cases/filosofia/etica/etica-della-cura.ragio", import.meta.url);
const HOBBES = new URL("../../../../cases/filosofia/politica/contrattualismo-hobbesiano.ragio", import.meta.url);
const KUHN = new URL("../../../../cases/filosofia/scienza/paradigmi-kuhn.ragio", import.meta.url);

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
    { id: "tesi_fonte_fonte_senza_url", title: "Fonte senza URL", url: null },
    { id: "tesi_fonte_fonte_online", title: "Fonte online", url: "https://example.org/ref" },
  ]);
});

test("metodi, statuto, note e ancore restano distinti e fanno round-trip", () => {
  const parsed = parse(`filosofia "Metodo"
elemento epoche :: metodo
  dice "Sospensione metodica dell'atteggiamento naturale."
  statuto attribuita
  attribuita_a "Edmund Husserl"
  nota "Non è una negazione scettica."
  fonte idee_i "Edmund Husserl, Ideen I (1913)"
  ancora idee_i localizzatore "§ 31"
elemento caso :: caso
  forma_caso schematico
  stato "esempio di compatibilità legacy"
`);
  assert.ok(parsed.ok);
  assert.equal(parsed.ragionamento.elementi[0]?.natura, "metodo");
  assert.equal(parsed.ragionamento.elementi[0]?.dimensione, "reality");
  assert.equal(parsed.ragionamento.elementi[0]?.stato, "Non è una negazione scettica.");
  assert.deepEqual(parsed.ragionamento.filosofia?.elements[0], {
    id: "epoche",
    kind: "metodo",
    text: "Sospensione metodica dell'atteggiamento naturale.",
    assertionKind: null,
    reconstructionStatus: "attribuita",
    attributedTo: "Edmund Husserl",
    caseForm: null,
    note: "Non è una negazione scettica.",
    sources: [{ id: "idee_i", title: "Edmund Husserl, Ideen I (1913)", url: null }],
    anchors: [{ sourceId: "idee_i", quote: null, locator: "§ 31" }],
    line: 2,
  });
  assert.equal(parsed.ragionamento.filosofia?.elements[1]?.caseForm, "schematico");
  assert.equal(parsed.ragionamento.filosofia?.elements[1]?.note, "esempio di compatibilità legacy");
  assert.deepEqual(parsed.avvisi, []);

  const roundTrip = parse(print(parsed.ragionamento));
  assert.ok(roundTrip.ok);
  assert.deepEqual(
    roundTrip.ragionamento.filosofia?.elements.map(({ id, kind, reconstructionStatus, attributedTo, caseForm, note, sources, anchors }) => ({
      id,
      kind,
      reconstructionStatus,
      attributedTo,
      caseForm,
      note,
      sources,
      anchors,
    })),
    parsed.ragionamento.filosofia?.elements.map(({ id, kind, reconstructionStatus, attributedTo, caseForm, note, sources, anchors }) => ({
      id,
      kind,
      reconstructionStatus,
      attributedTo,
      caseForm,
      note,
      sources,
      anchors,
    }))
  );
});

test("segnala un'ancora priva di una fonte dichiarata", () => {
  const parsed = parsePhilosophy(`filosofia "Ancore"
elemento tesi :: tesi
  ancora fonte_assente localizzatore "§ 4"
`);
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.avvisi.map(({ code }) => code), ["fonte_ancora_inesistente"]);
});

test("segnala i campi singoli duplicati ma conserva tutte le fonti", () => {
  const parsed = parsePhilosophy(`filosofia "Teoria"
elemento tesi :: tesi
  dice "Prima formulazione."
  dice "Seconda formulazione."
  natura normativa
  natura epistemica
  fonte "Prima fonte"
  fonte "Seconda fonte"
`);
  assert.ok(parsed.ok);
  const tesi = parsed.filosofia.elements[0];
  assert.equal(tesi.text, "Seconda formulazione.");
  assert.equal(tesi.assertionKind, "epistemica");
  assert.deepEqual(tesi.sources.map((source) => source.title), ["Prima fonte", "Seconda fonte"]);
  assert.deepEqual(
    parsed.avvisi.map(({ code, line }) => ({ code, line })),
    [
      { code: "campo_duplicato", line: 4 },
      { code: "campo_duplicato", line: 6 },
    ]
  );
});

test("valida la coppia di attribuzione e limita la forma al caso", () => {
  const parsed = parsePhilosophy(`filosofia "Campi"
elemento senza_autore :: tesi
  statuto attribuita
elemento autore_senza_statuto :: concetto
  attribuita_a "Aristotele"
elemento forma_su_tesi :: tesi
  forma_caso schematico
`);
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.avvisi.map(({ code }) => code), [
    "attribuzione_senza_autore",
    "autore_senza_statuto",
    "forma_caso_su_non_caso",
  ]);

  const valid = parsePhilosophy(`filosofia "Campi validi"
elemento attribuito :: tesi
  statuto attribuita
  attribuita_a "Aristotele"
elemento caso :: caso
  forma_caso esperimento_mentale
`);
  assert.ok(valid.ok);
  assert.deepEqual(valid.avvisi, []);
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

test("segnala relazioni con estremi di tipo semanticamente incompatibile senza scartarle", () => {
  const parsed = parsePhilosophy(`filosofia "Tipi delle relazioni"
elemento tesi :: tesi
elemento premessa :: premessa
elemento argomento :: argomento
elemento obiezione :: obiezione
elemento risposta :: risposta
relazione sostiene premessa -> tesi
relazione risponde_a risposta -> tesi
relazione premessa_di premessa -> argomento
`);
  assert.ok(parsed.ok);
  assert.deepEqual(
    parsed.avvisi.map(({ code, line }) => ({ code, line })),
    [
      { code: "relazione_tipizzata_non_compatibile", line: 7 },
      { code: "relazione_tipizzata_non_compatibile", line: 8 },
    ]
  );
  assert.equal(parsed.filosofia.relations.length, 3);
});

test("segnala relazioni duplicate senza rimuoverle dal grafo", () => {
  const parsed = parsePhilosophy(`filosofia "Prova"
elemento argomento :: argomento
elemento tesi :: tesi
relazione sostiene argomento -> tesi
relazione sostiene argomento -> tesi
`);
  assert.ok(parsed.ok);
  assert.equal(parsed.filosofia.relations.length, 2);
  assert.deepEqual(parsed.avvisi, [
    {
      code: "relazione_duplicata",
      message: "La relazione «sostiene argomento -> tesi» è dichiarata più volte.",
      line: 5,
    },
  ]);
});

test("esiti e forza delle relazioni sono tipizzati e fanno round-trip", () => {
  const parsed = parsePhilosophy(`filosofia "Esiti"
elemento risposta :: risposta
elemento obiezione :: obiezione
elemento argomento :: argomento
elemento tesi :: tesi
elemento caso :: caso
relazione risponde_a risposta -> obiezione esito attenuata
relazione sostiene argomento -> tesi forza debole
relazione mette_alla_prova caso -> tesi esito non_valutata
`);
  assert.ok(parsed.ok);
  assert.deepEqual(
    parsed.filosofia.relations.map(({ kind, outcome, strength }) => ({ kind, outcome, strength })),
    [
      { kind: "risponde_a", outcome: "attenuata", strength: null },
      { kind: "sostiene", outcome: null, strength: "debole" },
      { kind: "mette_alla_prova", outcome: "non_valutata", strength: null },
    ]
  );
  assert.deepEqual(parsed.avvisi, []);

  const complete = parse(`filosofia "Esiti"
elemento risposta :: risposta
elemento obiezione :: obiezione
elemento argomento :: argomento
elemento tesi :: tesi
relazione risponde_a risposta -> obiezione esito superata
relazione sostiene argomento -> tesi forza contestata
`);
  assert.ok(complete.ok);
  const roundTrip = parse(print(complete.ragionamento));
  assert.ok(roundTrip.ok);
  assert.deepEqual(
    roundTrip.ragionamento.relazioniFilosofiche?.map(({ tipo, outcome, strength }) => ({
      tipo,
      outcome,
      strength,
    })),
    [
      { tipo: "risponde_a", outcome: "superata", strength: null },
      { tipo: "sostiene", outcome: null, strength: "contestata" },
    ]
  );
});

test("segnala metadati ripetuti o incompatibili con il tipo di relazione", () => {
  const parsed = parsePhilosophy(`filosofia "Metadati"
elemento argomento :: argomento
elemento tesi :: tesi
elemento risposta :: risposta
elemento obiezione :: obiezione
relazione sostiene argomento -> tesi forza forte forza debole esito aperta
relazione risponde_a risposta -> obiezione esito aperta esito attenuata
`);
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.avvisi.map(({ code }) => code), [
    "metadato_relazione_duplicato",
    "esito_relazione_non_compatibile",
    "metadato_relazione_duplicato",
  ]);
  assert.equal(parsed.filosofia.relations[0]?.strength, "debole");
  assert.equal(parsed.filosofia.relations[0]?.outcome, "aperta");
  assert.equal(parsed.filosofia.relations[1]?.outcome, "attenuata");

  const badOutcome = parsePhilosophy(`filosofia "Metadati"
relazione risponde_a risposta -> obiezione esito incerto
`);
  assert.equal(badOutcome.ok, false);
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

test("le nuove ricostruzioni etiche e politiche parsa e non hanno lacune strutturali", () => {
  for (const file of [STOICISM, CARE_ETHICS, HOBBES]) {
    const parsed = parse(readFileSync(file, "utf8"));
    assert.ok(parsed.ok, `il caso ${file.pathname} deve parsare`);
    assert.deepEqual(parsed.avvisi, [], `il caso ${file.pathname} non deve avere avvisi`);
    assert.deepEqual(analyzePhilosophy(parsed.ragionamento), [], `il caso ${file.pathname} non deve avere lacune`);
  }
});

test("la ricostruzione di Kuhn distingue scienza normale, anomalie e cambi di paradigma", () => {
  const parsed = parse(readFileSync(KUHN, "utf8"));
  assert.ok(parsed.ok);
  assert.equal(parsed.ragionamento.profilo, "filosofia");
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "concetto_scienza_normale"));
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "concetto_incommensurabilita"));
  assert.deepEqual(parsed.avvisi, []);
  assert.deepEqual(analyzePhilosophy(parsed.ragionamento), []);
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
  const structuralCodes = (ragionamento: typeof parsed.ragionamento) =>
    analyzePhilosophy(ragionamento)
      .filter((finding) => finding.category === "strutturale")
      .map((finding) => finding.code);
  assert.deepEqual(
    structuralCodes(parsed.ragionamento),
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
    structuralCodes(conRispostaSenzaCollegamento),
    ["obiezione_senza_risposta"]
  );
  assert.deepEqual(
    structuralCodes({
      ...conRispostaSenzaCollegamento,
      relazioniFilosofiche: [
        ...(parsed.ragionamento.relazioniFilosofiche ?? []),
        { tipo: "risponde_a", da: "risposta_gnwt", a: "tesi_gnwt", line: 1 },
      ],
    }),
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
    structuralCodes(conRispostaAllObiezione),
    ["copertura_risposta_non_dichiarata", "copertura_risposta_non_dichiarata"]
  );
  assert.deepEqual(
    structuralCodes({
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
  const structuralCodes = analyzePhilosophy(parsed.ragionamento)
    .filter((finding) => finding.category === "strutturale")
    .map((finding) => finding.code);
  assert.deepEqual(
    structuralCodes,
    ["obiezione_senza_risposta"]
  );
  const roundTrip = parse(print(parsed.ragionamento));
  assert.ok(roundTrip.ok);
  assert.equal(
    roundTrip.ragionamento.relazioniFilosofiche?.length,
    parsed.ragionamento.relazioniFilosofiche?.length
  );
});

test("la ricostruzione della teoria critica mantiene distinti i tre approcci e i loro argomenti", () => {
  const parsed = parse(readFileSync(CRITICAL_THEORY, "utf8"));
  assert.ok(parsed.ok);
  assert.equal(parsed.ragionamento.profilo, "filosofia");
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "tesi_habermas"));
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "tesi_honneth"));
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "tesi_fraser"));
  assert.deepEqual(parsed.avvisi, []);
  assert.deepEqual(analyzePhilosophy(parsed.ragionamento), []);

  const testedTheses = parsed.ragionamento.relazioniFilosofiche
    ?.filter((relation) => relation.tipo === "mette_alla_prova" && relation.da === "caso_partecipazione")
    .map((relation) => relation.a)
    .sort();
  assert.deepEqual(testedTheses, ["tesi_fraser", "tesi_habermas", "tesi_honneth"]);

  const roundTrip = parse(print(parsed.ragionamento));
  assert.ok(roundTrip.ok);
  assert.equal(
    roundTrip.ragionamento.relazioniFilosofiche?.length,
    parsed.ragionamento.relazioniFilosofiche?.length
  );
});

test("la ricostruzione del transumanesimo separa autonomia, disuguaglianza e governance", () => {
  const parsed = parse(readFileSync(TRANSHUMANISM, "utf8"));
  assert.ok(parsed.ok);
  assert.equal(parsed.ragionamento.profilo, "filosofia");
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "tesi_potenziamento"));
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "tesi_cautela"));
  assert.deepEqual(parsed.avvisi, []);
  assert.deepEqual(analyzePhilosophy(parsed.ragionamento), []);

  const testedTheses = parsed.ragionamento.relazioniFilosofiche
    ?.filter((relation) => relation.tipo === "mette_alla_prova" && relation.da === "scenario_accesso")
    .map((relation) => relation.a)
    .sort();
  assert.deepEqual(testedTheses, ["tesi_cautela", "tesi_potenziamento"]);

  const roundTrip = parse(print(parsed.ragionamento));
  assert.ok(roundTrip.ok);
  assert.equal(
    roundTrip.ragionamento.relazioniFilosofiche?.length,
    parsed.ragionamento.relazioniFilosofiche?.length
  );
});

test("la ricostruzione fenomenologica distingue Husserl, Merleau-Ponty e le questioni aperte", () => {
  const parsed = parse(readFileSync(PHENOMENOLOGY, "utf8"));
  assert.ok(parsed.ok);
  assert.equal(parsed.ragionamento.profilo, "filosofia");
  assert.equal(
    parsed.ragionamento.titolo,
    "Fenomenologia: intenzionalità, mondo della vita e corpo"
  );
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "metodo_epoche"));
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "tesi_mondo_vita"));
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "tesi_corpo"));
  assert.ok(parsed.ragionamento.relazioniFilosofiche?.some(
    (relation) => relation.tipo === "variante_di" &&
      relation.da === "tesi_corpo" &&
      relation.a === "tesi_intenzionalita"
  ));
  assert.deepEqual(parsed.avvisi, []);
  assert.deepEqual(analyzePhilosophy(parsed.ragionamento), []);
  const metodo = parsed.ragionamento.filosofia?.elements.find((element) => element.id === "metodo_epoche");
  assert.equal(metodo?.kind, "metodo");
  assert.equal(metodo?.reconstructionStatus, "attribuita");
  assert.equal(metodo?.attributedTo, "Edmund Husserl");
  assert.deepEqual(metodo?.anchors, [
    { sourceId: "husserl_ideen_i", quote: null, locator: "Ideas I, § 31" },
  ]);

  const roundTrip = parse(print(parsed.ragionamento));
  assert.ok(roundTrip.ok);
  assert.equal(
    roundTrip.ragionamento.relazioniFilosofiche?.length,
    parsed.ragionamento.relazioniFilosofiche?.length
  );
});

test("il realismo strutturale distingue la tesi epistemica da quella ontica", () => {
  const parsed = parse(readFileSync(STRUCTURAL_REALISM, "utf8"));
  assert.ok(parsed.ok);
  assert.equal(parsed.ragionamento.profilo, "filosofia");
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "tesi_epistemica"));
  assert.ok(parsed.ragionamento.elementi.some((element) => element.id === "tesi_ontica"));
  assert.deepEqual(parsed.avvisi, []);
  assert.deepEqual(analyzePhilosophy(parsed.ragionamento), []);

  const supports = parsed.ragionamento.relazioniFilosofiche?.filter(
    (relation) => relation.tipo === "sostiene"
  );
  assert.deepEqual(
    supports?.map((relation) => [relation.da, relation.a]).sort(),
    [
      ["argomento_epistemico", "tesi_epistemica"],
      ["argomento_ontico", "tesi_ontica"],
    ]
  );
  const testedTheses = parsed.ragionamento.relazioniFilosofiche
    ?.filter((relation) => relation.tipo === "mette_alla_prova" && relation.da === "caso_struttura")
    .map((relation) => relation.a)
    .sort();
  assert.deepEqual(testedTheses, ["tesi_epistemica", "tesi_ontica"]);

  const roundTrip = parse(print(parsed.ragionamento));
  assert.ok(roundTrip.ok);
  assert.equal(
    roundTrip.ragionamento.relazioniFilosofiche?.length,
    parsed.ragionamento.relazioniFilosofiche?.length
  );
});

test("l'analisi segnala lacune del grafo e presenta isolamento e fonti come promemoria", () => {
  const parsed = parse(`filosofia "Regole"
elemento tesi_senza_argomento :: tesi
elemento tesi_sostenuta :: tesi
elemento argomento_collegato :: argomento
elemento argomento_orfano :: argomento
elemento premessa_descrittiva :: premessa
  natura descrittiva
elemento fatto_senza_fonte :: fatto
elemento concetto_isolato :: concetto
relazione sostiene argomento_collegato -> tesi_sostenuta
relazione premessa_di premessa_descrittiva -> argomento_collegato
`);
  assert.ok(parsed.ok);
  const findings = analyzePhilosophy(parsed.ragionamento);
  const byCode = (code: string) => findings.filter((finding) => finding.code === code);
  assert.deepEqual(byCode("tesi_senza_argomento").map((finding) => finding.elementIds), [
    ["tesi_senza_argomento"],
  ]);
  assert.deepEqual(byCode("argomento_non_collegato").map((finding) => finding.elementIds), [
    ["argomento_orfano"],
  ]);
  assert.deepEqual(byCode("argomento_senza_premesse").map((finding) => finding.elementIds), [
    ["argomento_orfano"],
  ]);
  assert.deepEqual(
    byCode("elemento_isolato").map((finding) => finding.elementIds[0]).sort(),
    ["argomento_orfano", "concetto_isolato", "fatto_senza_fonte", "tesi_senza_argomento"]
  );
  assert.deepEqual(
    byCode("fatto_senza_fonte").map((finding) => finding.elementIds[0]).sort(),
    ["fatto_senza_fonte", "premessa_descrittiva"]
  );
  assert.ok(byCode("elemento_isolato").every((finding) => finding.category === "promemoria"));
  assert.ok(byCode("fatto_senza_fonte").every((finding) => finding.category === "promemoria"));
  assert.ok(byCode("tesi_senza_argomento").every((finding) => finding.category === "strutturale"));
  assert.ok(byCode("argomento_non_collegato").every((finding) => finding.category === "strutturale"));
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
  const structuralFindings = (ragionamento: typeof parsed.ragionamento) =>
    analyzePhilosophy(ragionamento).filter((finding) => finding.category === "strutturale");
  assert.deepEqual(
    structuralFindings(parsed.ragionamento).map((finding) => finding.code),
    ["copertura_risposta_non_dichiarata"]
  );
  assert.deepEqual(
    structuralFindings({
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
    structuralFindings({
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

test("l'esito non conclusivo di una risposta produce un promemoria, non un giudizio", () => {
  const parsed = parse(`filosofia "Risposta aperta"
elemento obiezione :: obiezione
elemento tesi :: tesi
elemento risposta :: risposta
relazione contesta obiezione -> tesi
relazione risponde_a risposta -> obiezione esito aperta
`);
  assert.ok(parsed.ok);
  const findings = analyzePhilosophy(parsed.ragionamento).filter(
    (finding) => finding.code === "risposta_con_esito_non_conclusivo"
  );
  assert.deepEqual(findings, [
    {
      code: "risposta_con_esito_non_conclusivo",
      title: "Esito della risposta da rivedere",
      detail: "La risposta «risposta» è collegata all'obiezione, ma il suo esito è marcato «aperta».",
      elementIds: ["risposta", "obiezione"],
      category: "promemoria",
    },
  ]);

  const superata = parse(`filosofia "Risposta superata"
elemento obiezione :: obiezione
elemento tesi :: tesi
elemento risposta :: risposta
relazione contesta obiezione -> tesi
relazione risponde_a risposta -> obiezione esito superata
`);
  assert.ok(superata.ok);
  assert.equal(
    analyzePhilosophy(superata.ragionamento).some(
      (finding) => finding.code === "risposta_con_esito_non_conclusivo"
    ),
    false
  );
});
