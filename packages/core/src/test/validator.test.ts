// Test del validatore, sul modello a cinque dimensioni.
//
// Ogni test costruisce un Ragionamento a mano: il validatore non deve avere
// bisogno del parser per funzionare. È questo che lo rende indipendente.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "../parse.js";
import { print } from "../print.js";
import {
  validate,
  ALL_GAP_CODES,
  ALL_FALLACY_CODES,
  ALL_DEFECT_CODES,
  repertiPerElemento,
} from "../validator.js";
import {
  NATURA_DIMENSIONE,
  propagazione,
  type Elemento,
  type Natura,
  type Ragionamento,
} from "../model.js";

const rag = (over: Partial<Ragionamento> = {}): Ragionamento => ({
  titolo: "t",
  tipo: "politica",
  caso: "c",
  decisore: { id: "d", nome: "D" },
  interessati: [{ id: "i", nome: "I" }],
  documenti: [],
  elementi: [],
  ...over,
});

const el = (id: string, natura: Natura, over: Partial<Elemento> = {}): Elemento => ({
  id,
  natura,
  dimensione: NATURA_DIMENSIONE[natura],
  testo: `testo di ${id}`,
  fonte: null,
  fonteUrl: null,
  sostegno: natura === "scenario" ? "stimata" : null,
  scartata: null,
  valuta: [],
  di: null,
  adottata: false,
  cambiato: null,
  allineato: false,
  dipendeDa: [],
  tocca: [],
  obietta: [],
  rispondeA: null,
  replica: null,
  line: 1,
  campiAnomali: [],
  ...over,
});

const codes = (fs: Array<{ code: string }>) => fs.map((f) => f.code);

/** Un ragionamento ben formato: una scelta che passa dal Problem. */
const DOC = { id: "doc", titolo: "Documento di prova, con un titolo lungo", url: "https://x.org/d" };

const sano = (): Ragionamento =>
  rag({
    documenti: [DOC],
    elementi: [
      el("r1", "entita", { fonte: "Documento di prova", fonteUrl: DOC.url }),
      el("c1", "condizione", { fonte: "Documento di prova", fonteUrl: DOC.url, dipendeDa: ["r1"] }),
      el("s1", "scenario", { sostegno: "plausibile", dipendeDa: ["c1"] }),
      el("o1", "obiettivo", { dipendeDa: ["s1"] }),
      el("v1", "vincolo", { fonte: "Documento di prova", fonteUrl: DOC.url, dipendeDa: ["s1"] }),
      el("a1", "alternativa", {
        adottata: true,
        valuta: ["o1"],
        dipendeDa: ["o1", "v1", "s1"],
        tocca: ["i"],
      }),
      el("a2", "alternativa", { scartata: "costava troppo", valuta: ["o1"], dipendeDa: ["o1"] }),
      el("k1", "conseguenza", { di: "a1", fonte: "Documento di prova", fonteUrl: DOC.url, dipendeDa: ["a1"], tocca: ["i"] }),
      el("k2", "conseguenza", { di: "a2", fonte: "Documento di prova", fonteUrl: DOC.url, dipendeDa: ["a2"] }),
    ],
  });

test("un ragionamento completo e ben formato non produce reperti", () => {
  const rep = validate(sano());
  assert.deepEqual(codes(rep.lacune), []);
  assert.deepEqual(codes(rep.fallacie), []);
  assert.deepEqual(codes(rep.difetti), []);
  assert.deepEqual(codes(rep.sospetti), []);
  assert.deepEqual(codes(rep.stantii), []);
});

// ---------- lacune ----------

test("manca_dato_empirico quando nessun elemento è descrittivo", () => {
  const r = rag({
    elementi: [
      el("o1", "obiettivo"),
      el("a1", "alternativa", { adottata: true, valuta: ["o1"], tocca: ["i"] }),
      el("k1", "conseguenza", { di: "a1", fonte: "f" }),
    ],
  });
  assert.ok(codes(validate(r).lacune).includes("manca_dato_empirico"));
});

test("manca_dato_empirico su un elemento descrittivo senza fonte né dipendenze", () => {
  const rep = validate(sano());
  assert.deepEqual(codes(rep.lacune), []);
  const rotto = sano();
  rotto.elementi[0].fonte = null;
  const l = validate(rotto).lacune.filter((f) => f.code === "manca_dato_empirico");
  assert.equal(l.length, 1);
  assert.equal(l[0].dove.tipo, "elemento");
  if (l[0].dove.tipo === "elemento") assert.equal(l[0].dove.id, "r1");
  assert.match(l[0].dettaglio, /r1/);
});

test("manca_dato_empirico non scatta se l'elemento dipende da un altro", () => {
  const r = rag({
    elementi: [
      el("r1", "entita", { fonte: "f" }),
      el("r2", "entita", { dipendeDa: ["r1"] }),
      el("o1", "obiettivo"),
      el("a1", "alternativa", { adottata: true, valuta: ["o1"], tocca: ["i"] }),
      el("k1", "conseguenza", { di: "a1", fonte: "f" }),
    ],
  });
  assert.ok(!codes(validate(r).lacune).includes("manca_dato_empirico"));
});

test("manca_conseguenza su un'alternativa senza conseguenze stimate", () => {
  const r = sano();
  r.elementi = r.elementi.filter((e) => e.id !== "k2");
  const l = validate(r).lacune.filter((f) => f.code === "manca_conseguenza");
  assert.equal(l.length, 1);
  if (l[0].dove.tipo === "elemento") assert.equal(l[0].dove.id, "a2");
});

test("manca_alternativa quando ce n'è una sola", () => {
  const r = sano();
  r.elementi = r.elementi.filter((e) => e.id !== "a2" && e.id !== "k2");
  const l = validate(r).lacune.filter((f) => f.code === "manca_alternativa");
  assert.equal(l.length, 1);
  assert.match(l[0].dettaglio, /una sola alternativa/);
});

test("manca_alternativa su un'alternativa nominata senza motivo di scarto", () => {
  const r = sano();
  const a2 = r.elementi.find((e) => e.id === "a2")!;
  a2.scartata = null;
  const l = validate(r).lacune.filter((f) => f.code === "manca_alternativa");
  assert.equal(l.length, 1);
  if (l[0].dove.tipo === "elemento") assert.equal(l[0].dove.id, "a2");
});

test("manca_interesse quando nessun interessato è dichiarato", () => {
  const r = sano();
  r.interessati = [];
  for (const e of r.elementi) e.tocca = [];
  assert.ok(codes(validate(r).lacune).includes("manca_interesse"));
});

test("manca_interesse sull'interessato nominato e mai toccato", () => {
  const r = sano();
  r.interessati.push({ id: "dimenticato", nome: "il dimenticato" });
  const l = validate(r).lacune.filter((f) => f.code === "manca_interesse");
  assert.equal(l.length, 1);
  assert.equal(l[0].dove.tipo, "interessato");
  if (l[0].dove.tipo === "interessato") assert.equal(l[0].dove.id, "dimenticato");
});

test("manca_interesse quando la Decision non tocca nessuno", () => {
  const r = sano();
  for (const e of r.elementi) e.tocca = [];
  // l'interessato resta dichiarato ma non è toccato: due reperti
  const l = validate(r).lacune.filter((f) => f.code === "manca_interesse");
  assert.ok(l.length >= 2, JSON.stringify(l.map((x) => x.dettaglio)));
  assert.ok(l.some((f) => f.dove.tipo === "ragionamento"));
});

test("manca_valore quando Problem è vuota", () => {
  const r = rag({
    elementi: [
      el("r1", "entita", { fonte: "f" }),
      el("a1", "alternativa", { adottata: true, dipendeDa: ["r1"], tocca: ["i"] }),
      el("k1", "conseguenza", { di: "a1", fonte: "f" }),
    ],
  });
  assert.ok(codes(validate(r).lacune).includes("manca_valore"));
});

test("manca_valore quando ci sono vincoli ma nessun obiettivo", () => {
  const r = sano();
  r.elementi = r.elementi.filter((e) => e.id !== "o1");
  const a1 = r.elementi.find((e) => e.id === "a1")!;
  a1.valuta = [];
  a1.dipendeDa = ["v1", "s1"];
  const l = validate(r).lacune.filter((f) => f.code === "manca_valore");
  assert.equal(l.length, 1);
  assert.match(l[0].dettaglio, /vincoli/);
});

test("manca_obiettivo_valutato: un obiettivo che nessuna alternativa richiama", () => {
  const r = sano();
  r.elementi.push(el("o2", "obiettivo", { dipendeDa: ["s1"] }));
  const l = validate(r).lacune.filter((f) => f.code === "manca_obiettivo_valutato");
  assert.equal(l.length, 1);
  if (l[0].dove.tipo === "elemento") assert.equal(l[0].dove.id, "o2");
});

test("manca_obiettivo_valutato non scatta quando ogni obiettivo è valutato", () => {
  assert.ok(!codes(validate(sano()).lacune).includes("manca_obiettivo_valutato"));
});

test("manca_valuta: un'alternativa senza campo valuta", () => {
  const r = sano();
  const a2 = r.elementi.find((e) => e.id === "a2")!;
  a2.valuta = [];
  const l = validate(r).lacune.filter((f) => f.code === "manca_valuta");
  assert.equal(l.length, 1);
  if (l[0].dove.tipo === "elemento") assert.equal(l[0].dove.id, "a2");
});

test("manca_sostegno_scenario quando il grado non è dichiarato", () => {
  const r = sano();
  const s1 = r.elementi.find((e) => e.id === "s1")!;
  s1.sostegno = null;
  const l = validate(r).lacune.filter((f) => f.code === "manca_sostegno_scenario");
  assert.equal(l.length, 1);
  if (l[0].dove.tipo === "elemento") assert.equal(l[0].dove.id, "s1");
});

test("manca_sostegno_scenario non scatta su un grado dichiarato", () => {
  assert.ok(!codes(validate(sano()).lacune).includes("manca_sostegno_scenario"));
});

// ---------- fallacie ----------

test("prescrittivo_da_descrittivo: la Decision poggia solo su Reality e Context", () => {
  const r = rag({
    elementi: [
      el("r1", "entita", { fonte: "f" }),
      el("c1", "condizione", { fonte: "f", dipendeDa: ["r1"] }),
      el("o1", "obiettivo"),
      el("a1", "alternativa", { adottata: true, valuta: ["o1"], dipendeDa: ["c1"], tocca: ["i"] }),
      el("k1", "conseguenza", { di: "a1", fonte: "f" }),
    ],
  });
  const f = validate(r).fallacie.filter((x) => x.code === "prescrittivo_da_descrittivo");
  assert.equal(f.length, 1);
  if (f[0].dove.tipo === "elemento") assert.equal(f[0].dove.id, "a1");
  assert.match(f[0].dettaglio, /nessuno di questi elementi esprime un criterio di Problem/);
});

test("prescrittivo_da_descrittivo non scatta quando la catena tocca Problem", () => {
  assert.ok(!codes(validate(sano()).fallacie).includes("prescrittivo_da_descrittivo"));
});

test("prescrittivo_da_descrittivo non scatta su una Decision che non dipende da nulla", () => {
  const r = rag({
    elementi: [
      el("r1", "entita", { fonte: "f" }),
      el("o1", "obiettivo"),
      el("a1", "alternativa", { adottata: true, valuta: ["o1"], tocca: ["i"] }),
      el("k1", "conseguenza", { di: "a1", fonte: "f" }),
    ],
  });
  assert.ok(!codes(validate(r).fallacie).includes("prescrittivo_da_descrittivo"));
});

test("valore_travestito sul lessico valutativo in un'entità", () => {
  const r = rag({
    elementi: [el("r1", "entita", { fonte: "f", testo: "il manicomio era un luogo indegno" })],
  });
  const f = validate(r).fallacie.filter((x) => x.code === "valore_travestito");
  assert.equal(f.length, 1);
  assert.match(f[0].dettaglio, /indegno/);
});

test("valore_travestito non scatta su un obiettivo, che è normativo", () => {
  const r = rag({ elementi: [el("o1", "obiettivo", { testo: "evitare l'indegnità" })] });
  assert.ok(!codes(validate(r).fallacie).includes("valore_travestito"));
});

test("circolarità su un ciclo di dipendenze", () => {
  const r = rag({
    elementi: [
      el("r1", "entita", { fonte: "f", dipendeDa: ["s1"] }),
      el("s1", "scenario", { dipendeDa: ["r1"] }),
    ],
  });
  const f = validate(r).fallacie.filter((x) => x.code === "circolarita");
  assert.equal(f.length, 1);
  assert.match(f[0].dettaglio, /r1/);
  assert.match(f[0].dettaglio, /s1/);
});

test("circolarità: un ciclo lungo viene segnalato una volta sola", () => {
  const r = rag({
    elementi: [
      el("a", "entita", { fonte: "f", dipendeDa: ["b"] }),
      el("b", "scenario", { dipendeDa: ["c"] }),
      el("c", "obiettivo", { dipendeDa: ["a"] }),
    ],
  });
  assert.equal(validate(r).fallacie.filter((x) => x.code === "circolarita").length, 1);
});

test("assunzione_non_dichiarata su una premessa della catena senza fonte né sostegno", () => {
  const r = sano();
  const s1 = r.elementi.find((e) => e.id === "s1")!;
  s1.fonte = null;
  s1.dipendeDa = [];
  const f = validate(r).fallacie.filter((x) => x.code === "assunzione_non_dichiarata");
  assert.equal(f.length, 1);
  if (f[0].dove.tipo === "elemento") assert.equal(f[0].dove.id, "s1");
});

test("assunzione_non_dichiarata sul lessico («si presume»)", () => {
  const r = rag({ elementi: [el("o1", "obiettivo", { testo: "si presume che basti così" })] });
  const f = validate(r).fallacie.filter((x) => x.code === "assunzione_non_dichiarata");
  assert.equal(f.length, 1);
});

test("un'assunzione dichiarata tale non è una fallacia", () => {
  const r = rag({
    elementi: [
      el("r1", "entita", { fonte: "f" }),
      el("a1", "assunzione", { testo: "si presume che il modello sia fedele", dipendeDa: ["r1"] }),
      el("o1", "obiettivo", { dipendeDa: ["a1"] }),
      el("a2", "alternativa", { adottata: true, valuta: ["o1"], dipendeDa: ["a1"], tocca: ["i"] }),
      el("k1", "conseguenza", { di: "a2", fonte: "f" }),
    ],
  });
  const f = validate(r).fallacie.filter(
    (x) => x.code === "assunzione_non_dichiarata" && x.dove.tipo === "elemento" && x.dove.id === "a1"
  );
  assert.equal(f.length, 0);
});

// ---------- difetti ----------

test("difetti: riferimento rotto in una dipendenza dichiarata", () => {
  const r = sano();
  r.elementi[0].dipendeDa = ["fantasma"];
  const d = validate(r).difetti.filter(
    (x) => x.code === "riferimento_ignoto" && x.dettaglio.includes("fantasma")
  );
  assert.equal(d.length, 1);
  assert.match(d[0].dettaglio, /dichiara di dipendere/);
});

test("difetti: riferimento a un interessato che non esiste", () => {
  const r = sano();
  r.elementi[0].tocca = ["nessuno"];
  const d = validate(r).difetti.filter((x) => x.code === "riferimento_ignoto");
  assert.equal(d.length, 1);
});

test("difetti: un elemento vuoto, e il documento senza elementi", () => {
  const r = rag({ elementi: [el("r1", "entita", { testo: null, fonte: "f" })] });
  assert.ok(codes(validate(r).difetti).includes("elemento_senza_testo"));
  assert.ok(codes(validate(rag()).difetti).includes("nessun_elemento"));
});

test("difetti: campo non ammesso per la natura", () => {
  const r = sano();
  r.elementi.find((e) => e.id === "o1")!.campiAnomali = ["valuta"];
  const d = validate(r).difetti.filter((x) => x.code === "campo_non_ammesso");
  assert.equal(d.length, 1);
  assert.match(d[0].dettaglio, /«valuta»/);
});

test("difetti: una conseguenza senza alternativa", () => {
  const r = sano();
  r.elementi.find((e) => e.id === "k1")!.di = null;
  const d = validate(r).difetti.filter((x) => x.code === "conseguenza_senza_alternativa");
  assert.equal(d.length, 1);
});

test("difetti: due alternative adottate", () => {
  const r = sano();
  r.elementi.find((e) => e.id === "a2")!.adottata = true;
  assert.ok(codes(validate(r).difetti).includes("decisione_ambigua"));
});

test("difetti: nessuna decisione", () => {
  const r = rag({
    elementi: [el("r1", "entita", { fonte: "f" }), el("o1", "obiettivo")],
  });
  assert.ok(codes(validate(r).difetti).includes("nessuna_decisione"));
});

test("difetti: identificatore duplicato", () => {
  const r = rag({
    elementi: [
      el("r1", "entita", { fonte: "f" }),
      el("r1", "condizione", { fonte: "f", line: 9 }),
    ],
  });
  assert.ok(codes(validate(r).difetti).includes("identificatore_duplicato"));
});

test("difetti: la fonte citata non è fra i documenti", () => {
  const r = sano();
  r.documenti = [{ id: "doc", titolo: "t", url: "https://x.org/unica" }];
  r.elementi[0].fonteUrl = "https://x.org/altra";
  assert.ok(codes(validate(r).difetti).includes("fonte_ignota"));
});

// ---------- sospetti ----------

test("sospetto: uno Scenario che dipende da una Decision", () => {
  const r = sano();
  r.elementi.find((e) => e.id === "s1")!.dipendeDa = ["a1"];
  const s = validate(r).sospetti.filter((x) => x.code === "dipendenza_retrograda");
  assert.equal(s.length, 1);
  if (s[0].dove.tipo === "elemento") assert.equal(s[0].dove.id, "s1");
  assert.match(s[0].dettaglio, /risale l'ordine delle dimensioni/);
});

test("un sospetto non è un difetto: la dipendenza retrograda non finisce nei difetti", () => {
  const r = sano();
  r.elementi.find((e) => e.id === "s1")!.dipendeDa = ["a1"];
  assert.deepEqual(codes(validate(r).difetti), []);
});

test("nessun sospetto quando l'ordine è rispettato", () => {
  assert.deepEqual(codes(validate(sano()).sospetti), []);
});

// ---------- propagazione ----------

test("propagazione: gli elementi a valle di un cambiamento diventano stantii", () => {
  const r = sano();
  r.elementi.find((e) => e.id === "s1")!.cambiato = "la previsione è smentita";
  const s = validate(r).stantii.filter((x) => x.code === "elemento_stantio");
  const ids = s.map((f) => (f.dove.tipo === "elemento" ? f.dove.id : "")).sort();
  // da s1 dipendono o1, v1, a1; da o1 dipendono a1 e a2; da a1 dipende k1, da a2 dipende k2
  assert.deepEqual(ids, ["a1", "a2", "k1", "k2", "o1", "v1"]);
});

test("propagazione: l'elemento cambiato non è stantio di se stesso", () => {
  const r = sano();
  r.elementi.find((e) => e.id === "s1")!.cambiato = "x";
  const ids = validate(r).stantii.map((f) => (f.dove.tipo === "elemento" ? f.dove.id : ""));
  assert.ok(!ids.includes("s1"));
});

test("propagazione: un elemento riallineato non è stantio", () => {
  const r = sano();
  r.elementi.find((e) => e.id === "s1")!.cambiato = "x";
  r.elementi.find((e) => e.id === "o1")!.allineato = true;
  const ids = validate(r).stantii.map((f) => (f.dove.tipo === "elemento" ? f.dove.id : ""));
  assert.ok(!ids.includes("o1"));
  assert.ok(ids.includes("a1"));
});

test("propagazione: il percorso è riportato nel dettaglio", () => {
  const r = sano();
  r.elementi.find((e) => e.id === "s1")!.cambiato = "x";
  const k1 = validate(r).stantii.find(
    (f) => f.dove.tipo === "elemento" && f.dove.id === "k1"
  );
  assert.ok(k1);
  assert.match(k1!.dettaglio, /s1 → a1 → k1/);
});

test("propagazione diretta: due cambiamenti si incontrano senza duplicare lo stantio", () => {
  const r = sano();
  const s = propagazione(r, ["s1", "o1"]);
  const ids = s.map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes("a1"));
});

test("senza elementi cambiati non si propaga nulla", () => {
  assert.deepEqual(codes(validate(sano()).stantii), []);
});

// ---------- il vincolo di obiettivo ----------

test("il report non contiene alcun voto o giudizio sulla decisione", () => {
  const rep = validate(sano()) as unknown as Record<string, unknown>;
  for (const key of Object.keys(rep)) {
    assert.ok(
      ["lacune", "fallacie", "difetti", "sospetti", "stantii", "conteggi"].includes(key),
      `il report espone un campo non previsto: ${key}`
    );
  }
  const nums = Object.entries(rep)
    .filter(([, v]) => typeof v === "number")
    .map(([k]) => k);
  assert.deepEqual(nums, []);
});

test("nessun reperto espone un punteggio", () => {
  const rep = validate(sano());
  const r2 = sano();
  r2.elementi[0].fonte = null;
  const con = validate(r2);
  for (const f of [...rep.lacune, ...con.lacune, ...con.fallacie, ...con.difetti]) {
    const chiavi = Object.keys(f);
    for (const k of chiavi) {
      assert.notEqual(k, "punteggio");
      assert.notEqual(k, "score");
      assert.notEqual(k, "severita");
      assert.notEqual(k, "gravita");
    }
  }
});

test("i cataloghi sono completi e stabili", () => {
  assert.equal(ALL_GAP_CODES.length, 10);
  assert.equal(ALL_FALLACY_CODES.length, 4);
  assert.equal(ALL_DEFECT_CODES.length, 12);
});

test("ogni reperto ha un dettaglio, un perché e una posizione", () => {
  const r = sano();
  r.elementi[0].fonte = null;
  r.elementi.find((e) => e.id === "s1")!.sostegno = null;
  r.elementi.find((e) => e.id === "a2")!.scartata = null;
  const rep = validate(r);
  const tutti = [
    ...rep.lacune,
    ...rep.fallacie,
    ...rep.difetti,
    ...rep.sospetti,
    ...rep.stantii,
  ];
  assert.ok(tutti.length > 0);
  for (const f of tutti) {
    assert.ok(f.dettaglio.length > 20, f.code);
    assert.ok(f.perche.length > 40, f.code);
    assert.ok(f.dove.tipo, f.code);
  }
});

test("le obiezioni umane vengono ricondotte al reperto che le riguarda", () => {
  const senzaDado = sano();
  senzaDado.elementi[0].fonte = null;
  const senza = validate(senzaDado).lacune.find((f) => f.code === "manca_dato_empirico");
  const con = validate(senzaDado, {
    obiezioni: [{ code: "manca_dato_empirico", targetId: "r1" }],
  }).lacune.find((f) => f.code === "manca_dato_empirico");
  assert.equal(senza?.obiezioniUmane, 0);
  assert.equal(con?.obiezioniUmane, 1);
});

test("i reperti si possono raggruppare per elemento", () => {
  const r = sano();
  r.elementi[0].fonte = null;
  const m = repertiPerElemento(validate(r));
  assert.ok(m.get("r1")?.some((f) => f.code === "manca_dato_empirico"));
});

// --- il caso storico ---

test("il caso storico si analizza e produce reperti motivati", () => {
  const src = readFileSync(new URL("../../../../cases/decisioni/infrastrutture/vajont-1963.ragio", import.meta.url), "utf8");
  const r = parse(src);
  assert.ok(r.ok);
  const rep = validate(r.ragionamento);
  // la ricostruzione è completa per costruzione: nessun difetto, nessun sospetto
  assert.deepEqual(codes(rep.difetti), []);
  assert.deepEqual(codes(rep.sospetti), []);
  for (const f of [...rep.lacune, ...rep.fallacie, ...rep.difetti, ...rep.stantii]) {
    assert.ok(f.dettaglio.length > 20, f.code);
    assert.ok(f.perche.length > 40, f.code);
  }
});

test("il caso storico mostra la propagazione da una previsione smentita", () => {
  const src = readFileSync(new URL("../../../../cases/decisioni/infrastrutture/vajont-1963.ragio", import.meta.url), "utf8");
  const r = parse(src);
  assert.ok(r.ok);
  const rep = validate(r.ragionamento);
  const ids = rep.stantii.map((f) => (f.dove.tipo === "elemento" ? f.dove.id : ""));
  assert.ok(ids.includes("v_quota700"), JSON.stringify(ids));
  assert.ok(ids.includes("d_alzare_715"), JSON.stringify(ids));
});

test("il caso storico regge il round-trip dopo la stampa canonica", () => {
  const src = readFileSync(new URL("../../../../cases/decisioni/infrastrutture/vajont-1963.ragio", import.meta.url), "utf8");
  const r = parse(src);
  assert.ok(r.ok);
  const testo = print(r.ragionamento);
  const r2 = parse(testo);
  assert.ok(r2.ok);
  assert.deepEqual(validate(r2.ragionamento).conteggi, validate(r.ragionamento).conteggi);
});

// --- il secondo caso storico: una decisione ragionevole con esito infausto ---
//
// Questo caso esiste per il verso opposto a quello del Vajont: non deve mostrare
// che il validatore sa accusare, ma che sa tacere quando la struttura regge.
// La decisione del 1976 è difendibile con le informazioni di allora e l'esito è
// cattivo; eppure non c'è una fallacia strutturale da trovare. Il test lega il
// caso a questa proprietà: se qualcuno lo riscrive in modo da fargli produrre
// lacune o fallacie, il test cade, e cade dalla parte giusta.

const SUINA = new URL("../../../../cases/decisioni/salute/influenza-suina-1976.ragio", import.meta.url);

/** Il profilo di un caso storico: elementi, reperti per famiglia, stantii. */
function profilo(file: URL) {
  const src = readFileSync(file, "utf8");
  const r = parse(src);
  assert.ok(r.ok, `il caso ${file.pathname} deve parsare`);
  const rep = validate(r.ragionamento);
  return { rag: r.ragionamento, rep };
}

test("il caso dell'influenza suina parsa e popola tutte e cinque le dimensioni", () => {
  const { rag } = profilo(SUINA);
  const perDimensione = new Map<string, number>();
  for (const e of rag.elementi) perDimensione.set(e.dimensione, (perDimensione.get(e.dimensione) ?? 0) + 1);
  for (const d of ["reality", "context", "scenario", "problem", "decision"]) {
    assert.ok((perDimensione.get(d) ?? 0) > 0, `la dimensione ${d} è vuota`);
  }
  // le fonti sono dichiarate e richiamate: nessuna citazione orfana
  assert.ok(rag.documenti.length >= 2);
  assert.ok(rag.interessati.length >= 3);
});

test("il caso dell'influenza suina non produce lacune, fallacie, difetti né sospetti", () => {
  const { rep } = profilo(SUINA);
  assert.deepEqual(codes(rep.lacune), []);
  assert.deepEqual(codes(rep.fallacie), []);
  assert.deepEqual(codes(rep.difetti), []);
  assert.deepEqual(codes(rep.sospetti), []);
});

test("l'unico reperto del caso dell'influenza suina è la propagazione della previsione smentita", () => {
  const { rep } = profilo(SUINA);
  // quattro stantii, tutti a valle della previsione sull'ondata 1976-77
  assert.equal(rep.stantii.length, 4);
  assert.deepEqual([...new Set(rep.stantii.map((f) => f.code))], ["elemento_stantio"]);
  for (const f of rep.stantii) {
    assert.ok(f.dettaglio.includes("s_ondata_1976_77"), f.dettaglio);
  }
  // le due alternative non sono stantie insieme: quella scartata poggia sul
  // ceppo, non sul tempo dell'ondata, e non deve seguire il cambiamento di quella
  const ids = rep.stantii.map((f) => (f.dove.tipo === "elemento" ? f.dove.id : ""));
  assert.ok(!ids.includes("a_stoccaggio"), JSON.stringify(ids));
});

test("il caso dell'influenza suina regge il round-trip dopo la stampa canonica", () => {
  const { rag } = profilo(SUINA);
  const r2 = parse(print(rag));
  assert.ok(r2.ok);
  assert.deepEqual(validate(r2.ragionamento).conteggi, validate(rag).conteggi);
});

test("i due casi storici hanno profili diversi: il Vajont porta una lacuna, la suina nessuna", () => {
  const vajont = profilo(new URL("../../../../cases/decisioni/infrastrutture/vajont-1963.ragio", import.meta.url));
  const suina = profilo(SUINA);
  // il caso costruito per mostrare una previsione usata come certezza ha una lacuna
  assert.ok(vajont.rep.lacune.length > 0);
  // il caso costruito per mostrare una decisione difendibile non ne ha nessuna
  assert.equal(suina.rep.lacune.length, 0);
  assert.notDeepEqual(codes(vajont.rep.lacune), codes(suina.rep.lacune));
});
