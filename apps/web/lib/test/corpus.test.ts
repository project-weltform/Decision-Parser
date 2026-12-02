// Il test che lega i conteggi del corpus al validatore.
//
// La pagina `/corpus` somma numeri presi dai casi. Se quei numeri divergessero
// dal validatore — perché qualcuno li ha ricalcolati a mano, perché un caso
// rotto è entrato nella somma, perché un codice è stato aggiunto a una lista e
// non all'altra — la pagina mostrerebbe un corpus che non esiste. Qui si
// sorvegliano i tre modi in cui può succedere.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALL_DEFECT_CODES,
  ALL_FALLACY_CODES,
  ALL_GAP_CODES,
  ALL_STALE_CODES,
  ALL_SUSPECT_CODES,
  parse,
  validate,
  type FindingCode,
} from "@ragio/core";
import {
  costruisciCorpus,
  costruisciCorpusFilosofico,
  famigliaDi,
  tuttiICodici,
  type CasoGrezzo,
} from "../corpus.ts";
import { REGISTRO_REPERTI } from "../documentazione.ts";

const VAJONT = `ragionamento "Un caso di prova"
caso "Italia, 1963. Una decisione presa nel 1962 e portata avanti fino al 1963."

decisore giunta: "la giunta"

elemento diga :: entita
  dice "la diga esiste dal 1961"

elemento quota :: scenario
  dice "il livello del lago resterà sotto la soglia"
  dipende da diga

elemento sicurezza :: obiettivo
  dice "non allagare la valle"

elemento alzare :: alternativa
  dice "portare il lago oltre la quota"
  adottata
  dipende da quota

elemento conseguenza_alzare :: conseguenza
  dice "l'acqua arriva in valle"
  di alzare
`;

const ROTTO = `ragionamento "un caso che non parsa"
elemento senza_chiusura :: entita
  dice "manca la virgoletta
`;

const FILOSOFIA = `filosofia "Una teoria di prova"
elemento tesi :: tesi
elemento argomento :: argomento
elemento obiezione :: obiezione
elemento risposta :: risposta
elemento caso :: caso
relazione sostiene argomento -> tesi forza debole
relazione contesta obiezione -> tesi forza contestata
relazione risponde_a risposta -> obiezione esito aperta
relazione mette_alla_prova caso -> tesi esito non_valutata
relazione affronta risposta -> caso
`;

function grezzo(id: string, source: string): CasoGrezzo {
  return { id, file: `${id}.ragio`, esito: parse(source) };
}

test("il corpus filosofico conta elementi, relazioni e metadati senza mescolarli alle decisioni", () => {
  const filosofico = grezzo("filosofia/prova", FILOSOFIA);
  const decisionale = grezzo("decisione-prova", VAJONT);
  const corpus = costruisciCorpus([decisionale, filosofico], [], [filosofico]);
  const teoria = corpus.filosofia.casi[0];

  assert.deepEqual(corpus.casi.map((caso) => caso.id), ["decisione-prova"]);
  assert.equal(corpus.filosofia.casi.length, 1);
  assert.equal(corpus.filosofia.elementi, 5);
  assert.equal(corpus.filosofia.relazioni, 5);
  assert.equal(teoria.perTipoElemento.tesi, 1);
  assert.equal(teoria.perTipoElemento.metodo, 0);
  assert.equal(teoria.perTipoRelazione.risponde_a, 1);
  assert.equal(teoria.perEsito.aperta, 1);
  assert.equal(teoria.perEsito.non_valutata, 1);
  assert.equal(teoria.perEsito.non_dichiarato, 0);
  assert.equal(teoria.perForza.debole, 1);
  assert.equal(teoria.perForza.contestata, 1);
  assert.equal(teoria.perForza.non_dichiarata, 0);
  assert.equal(
    corpus.filosofia.rilieviStrutturali + corpus.filosofia.promemoria,
    teoria.rilievi.length
  );
  assert.equal(corpus.filosofia.perTipoElemento.tesi, 1);
});

test("gli esiti e la forza senza valore sono conteggiati solo sui tipi di relazione pertinenti", () => {
  const filosofia = parse(`filosofia "Metadati non dichiarati"
elemento tesi :: tesi
elemento risposta :: risposta
elemento obiezione :: obiezione
elemento argomento :: argomento
elemento caso :: caso
relazione risponde_a risposta -> obiezione
relazione mette_alla_prova caso -> tesi esito superata
relazione sostiene argomento -> tesi
`);
  assert.ok(filosofia.ok);
  const corpus = costruisciCorpusFilosofico([
    { id: "filosofia/non-dichiarati", file: "filosofia/non-dichiarati.ragio", esito: filosofia },
  ]);
  assert.deepEqual(corpus.perEsito, {
    aperta: 0,
    attenuata: 0,
    superata: 1,
    non_valutata: 0,
    non_dichiarato: 1,
  });
  assert.deepEqual(corpus.perForza, {
    forte: 0,
    debole: 0,
    contestata: 0,
    non_dichiarata: 1,
  });
});

test("gli stantii contati coincidono con quelli del validatore sul caso", () => {
  const esito = parse(VAJONT);
  assert.ok(esito.ok, "il caso di prova deve parsare");
  const report = validate(esito.ragionamento);
  const corpus = costruisciCorpus([grezzo("prova", VAJONT)]);
  assert.equal(corpus.stantii, report.stantii.length);
  assert.equal(corpus.casi[0].stantii, report.stantii.length);
});

test("il totale dei reperti per famiglia coincide con il validatore", () => {
  const esito = parse(VAJONT);
  assert.ok(esito.ok);
  const report = validate(esito.ragionamento);
  const corpus = costruisciCorpus([grezzo("prova", VAJONT)]);
  assert.equal(corpus.perFamiglia.lacuna, report.lacune.length);
  assert.equal(corpus.perFamiglia.fallacia, report.fallacie.length);
  assert.equal(corpus.perFamiglia.difetto, report.difetti.length);
  assert.equal(corpus.perFamiglia.sospetto, report.sospetti.length);
  assert.equal(corpus.perFamiglia.stantio, report.stantii.length);
  assert.equal(corpus.casi[0].reperti, corpus.reperti.length);
});

test("la somma per codice coincide con i conteggi del validatore", () => {
  const esito = parse(VAJONT);
  assert.ok(esito.ok);
  const report = validate(esito.ragionamento);
  const corpus = costruisciCorpus([grezzo("prova", VAJONT)]);
  for (const c of corpus.perCodice) {
    assert.equal(
      c.totale,
      report.conteggi[c.code] ?? 0,
      `il conteggio di ${c.code} diverge dal validatore`
    );
  }
});

test("gli obiettivi non valutati sono gli stessi che il validatore nomina", () => {
  const esito = parse(VAJONT);
  assert.ok(esito.ok);
  const report = validate(esito.ragionamento);
  const attesi = report.lacune.filter((f) => f.code === "manca_obiettivo_valutato");
  const corpus = costruisciCorpus([grezzo("prova", VAJONT)]);
  assert.equal(corpus.obiettiviNonValutati.length, attesi.length);
});

test("un caso non parsabile non entra nei conteggi e compare fra gli illeggibili", () => {
  const corpus = costruisciCorpus([grezzo("prova", VAJONT), grezzo("rotto", ROTTO)]);
  const valido = costruisciCorpus([grezzo("prova", VAJONT)]);
  assert.equal(corpus.illeggibili.length, 1);
  assert.equal(corpus.illeggibili[0].id, "rotto");
  assert.ok(corpus.illeggibili[0].errore, "il caso rotto deve portare il proprio errore");
  assert.equal(corpus.casi.length, 1, "il caso rotto non è un caso leggibile");
  // nessun conteggio cambia: la pagina non deve sommare il caso rotto come zero
  assert.equal(corpus.totaleElementi, valido.totaleElementi);
  assert.equal(corpus.stantii, valido.stantii);
  assert.equal(corpus.reperti.length, valido.reperti.length);
  assert.deepEqual(corpus.perFamiglia, valido.perFamiglia);
  assert.equal(corpus.elementi.length, valido.elementi.length);
});

test("un file illeggibile (senza esito di parsing) è trattato come un caso in errore", () => {
  const corpus = costruisciCorpus([
    grezzo("prova", VAJONT),
    { id: "sparito", file: "sparito.ragio", errore: { message: "il file non è leggibile" } },
  ]);
  assert.equal(corpus.casi.length, 1);
  assert.equal(corpus.illeggibili.length, 1);
  assert.equal(corpus.illeggibili[0].id, "sparito");
});

test("i codici contati sono esattamente la lista del validatore, una volta ciascuno", () => {
  const attesi = [
    ...ALL_GAP_CODES,
    ...ALL_FALLACY_CODES,
    ...ALL_DEFECT_CODES,
    ...ALL_SUSPECT_CODES,
    ...ALL_STALE_CODES,
  ];
  assert.deepEqual(tuttiICodici(), attesi);
  const corpus = costruisciCorpus([]);
  assert.deepEqual(
    corpus.perCodice.map((c) => c.code),
    attesi
  );
  // un codice mai comparso compare comunque, con zero: la sua assenza è un fatto
  assert.equal(corpus.codiciAssenti.length, attesi.length);
});

test("i codici contati sono gli stessi che la documentazione spiega", () => {
  const contati = new Set<FindingCode>(tuttiICodici());
  const documentati = new Set<FindingCode>(REGISTRO_REPERTI.map((r) => r.code));
  assert.deepEqual(
    [...contati].filter((c) => !documentati.has(c)),
    [],
    "il corpus conta codici che la documentazione non spiega"
  );
  assert.deepEqual(
    [...documentati].filter((c) => !contati.has(c)),
    [],
    "la documentazione spiega codici che il corpus non conta"
  );
});

test("la famiglia di ogni codice viene dalle liste vere, non dal nome", () => {
  for (const c of ALL_GAP_CODES) assert.equal(famigliaDi(c), "lacuna");
  for (const c of ALL_FALLACY_CODES) assert.equal(famigliaDi(c), "fallacia");
  for (const c of ALL_DEFECT_CODES) assert.equal(famigliaDi(c), "difetto");
  for (const c of ALL_SUSPECT_CODES) assert.equal(famigliaDi(c), "sospetto");
  for (const c of ALL_STALE_CODES) assert.equal(famigliaDi(c), "stantio");
});

test("obiettivi e alternative si contano per natura, non per dimensione", () => {
  const esito = parse(VAJONT);
  assert.ok(esito.ok);
  const rag = esito.ragionamento;
  const obiettivi = rag.elementi.filter((e) => e.natura === "obiettivo").length;
  const alternative = rag.elementi.filter((e) => e.natura === "alternativa").length;
  const corpus = costruisciCorpus([grezzo("prova", VAJONT)]);
  assert.equal(corpus.casi[0].obiettivi, obiettivi);
  assert.equal(corpus.casi[0].alternative, alternative);
  assert.equal(corpus.obiettivi, obiettivi);
  assert.equal(corpus.alternative, alternative);
  // la dimensione Problem può contenere criticità e vincoli: non è la stessa cosa
  assert.ok(corpus.casi[0].perDimensione.problem >= corpus.casi[0].obiettivi);
});

test("gli elementi raccolti hanno tutti i campi che il JSON promette", () => {
  const corpus = costruisciCorpus([grezzo("prova", VAJONT)]);
  const esito = parse(VAJONT);
  assert.ok(esito.ok);
  assert.equal(corpus.elementi.length, esito.ragionamento.elementi.length);
  for (const e of corpus.elementi) {
    assert.equal(e.casoId, "prova");
    assert.ok(e.id.length > 0);
    assert.ok(e.dimensione.length > 0);
    assert.ok(e.riga >= 1);
    assert.ok(Array.isArray(e.valuta));
    assert.ok(Array.isArray(e.dipendeDa));
  }
  const totale = corpus.elementi.reduce((n, e) => n + e.reperti, 0);
  assert.equal(totale, corpus.reperti.filter((r) => r.elemento !== null).length);
});

test("le obiezioni si contano per caso e non alterano i reperti", () => {
  const corpus = costruisciCorpus([grezzo("prova", VAJONT)], [
    {
      id: "1",
      caseId: "prova",
      author: "giuseppe",
      targetId: "alzare",
      code: "prescrittivo_da_descrittivo",
      text: "l'alternativa non tocca un criterio",
      createdAt: "2026-11-30T00:00:00.000Z",
    },
  ]);
  assert.equal(corpus.obiezioni.length, 1);
  assert.equal(corpus.casi[0].obiezioni, 1);
  const senza = costruisciCorpus([grezzo("prova", VAJONT)]);
  assert.equal(corpus.reperti.length, senza.reperti.length);
});
