// Test delle icone delle dimensioni e delle impostazioni che le conservano.
//
// Girano su una cartella temporanea (casi e `.data` propri): non toccano
// `cases/` e non lasciano un `impostazioni.json` di collaudo nel repository.
//
// Che cosa si controlla: che il set curato sia coerente (ogni dimensione ha le
// sue alternative, nessun id ripetuto fra dimensioni, il default appartiene al
// set); che una lettura senza file valga i default; che un valore sconosciuto o
// corrotto ricada sul default e lo dichiari, senza lanciare; che una scrittura
// si rilegga identica; che un'icona fuori dal set venga rifiutata.

import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DIMENSIONI, type Dimensione } from "@ragio/core";
import {
  ICONE,
  ICONA_PREDEFINITA,
  iconePredefinite,
  iconaAmmessa,
  normalizzaIcone,
  variante,
} from "../icone.ts";
import {
  IconaNonAmmessa,
  leggiImpostazioni,
  iconeCorrenti,
  ripristinaIcone,
  scriviIcona,
} from "../impostazioni.ts";

/** Un ambiente con casi e `.data` in una cartella temporanea. */
async function ambiente() {
  const radice = await fs.mkdtemp(join(tmpdir(), "ragio-icone-"));
  const casi = join(radice, "cases");
  const data = join(radice, ".data");
  await fs.mkdir(casi, { recursive: true });
  return {
    dirs: { casi, data },
    file: join(data, "impostazioni.json"),
    scriviFile: async (contenuto: string) => {
      await fs.mkdir(data, { recursive: true });
      await fs.writeFile(join(data, "impostazioni.json"), contenuto, "utf8");
    },
    leggiFile: () => fs.readFile(join(data, "impostazioni.json"), "utf8"),
    pulisci: () => fs.rm(radice, { recursive: true, force: true }),
  };
}

test("il set curato: ogni dimensione ha almeno cinque alternative, con etichetta", () => {
  for (const d of DIMENSIONI) {
    const v = ICONE[d];
    assert.ok(v.length >= 5, `${d} offre ${v.length} icone, meno di cinque`);
    for (const x of v) {
      assert.ok(x.id && /^[a-z0-9-]+$/.test(x.id), `${d}/${x.id}: id non valido`);
      assert.ok(x.etichetta.trim().length > 0, `${d}/${x.id}: manca l'etichetta`);
      assert.ok(x.descrizione.trim().length > 0, `${d}/${x.id}: manca la descrizione`);
    }
    // nessun id ripetuto dentro la dimensione
    const ids = v.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length, `${d}: id ripetuti`);
  }
});

test("le icone non si scambiano fra dimensioni: ogni id appartiene a una sola dimensione", () => {
  const visti = new Map<string, Dimensione>();
  for (const d of DIMENSIONI) {
    for (const v of ICONE[d]) {
      assert.ok(!visti.has(v.id), `«${v.id}» compare in ${visti.get(v.id)} e in ${d}`);
      visti.set(v.id, d);
    }
  }
});

test("il default di ogni dimensione appartiene al suo set", () => {
  for (const d of DIMENSIONI) {
    assert.ok(iconaAmmessa(d, ICONA_PREDEFINITA[d]), `${d}: il default ${ICONA_PREDEFINITA[d]} non è nel set`);
    assert.ok(variante(d, ICONA_PREDEFINITA[d]), `${d}: il default non si risolve a una variante`);
  }
});

test("un id di un'altra dimensione non è ammesso", () => {
  assert.equal(iconaAmmessa("decision", "cubo"), false, "il cubo è di Reality");
  assert.equal(iconaAmmessa("reality", "bilancia"), false, "la bilancia è di Decision");
  assert.equal(iconaAmmessa("reality", "cubo"), true);
});

test("senza file le impostazioni valgono i default e non lanciano", async () => {
  const a = await ambiente();
  try {
    const lette = await leggiImpostazioni(a.dirs);
    assert.equal(lette.mancante, true);
    assert.equal(lette.erroreLettura, null);
    assert.deepEqual(lette.scarti, []);
    assert.deepEqual(lette.impostazioni.icone, iconePredefinite());
  } finally {
    await a.pulisci();
  }
});

test("un valore corrotto ricade sul default e lo dichiara, senza lanciare", async () => {
  const a = await ambiente();
  try {
    // id sconosciuto, dimensione inesistente, valore non stringa, JSON intero
    await a.scriviFile(
      JSON.stringify({
        versione: 1,
        icone: { reality: "esiste-solo-qui", decisone: "cubo", context: 42, scenario: "dado" },
      })
    );
    const lette = await leggiImpostazioni(a.dirs);
    assert.equal(lette.impostazioni.icone.reality, ICONA_PREDEFINITA.reality, "id ignoto → default");
    assert.equal(lette.impostazioni.icone.context, ICONA_PREDEFINITA.context, "valore non stringa → default");
    assert.equal(lette.impostazioni.icone.scenario, "dado", "il valore valido resta");
    assert.equal(lette.scarti.length, 3, "tre scostamenti dichiarati");
    assert.ok(lette.scarti.some((s) => s.dimensione === "reality"));
    assert.ok(lette.scarti.some((s) => s.dimensione === "decisone"), "la dimensione inesistente è dichiarata");
  } finally {
    await a.pulisci();
  }
});

test("un file che non è JSON ricade sui default e lo dice", async () => {
  const a = await ambiente();
  try {
    await a.scriviFile("{ questo non è json");
    const lette = await leggiImpostazioni(a.dirs);
    assert.deepEqual(lette.impostazioni.icone, iconePredefinite());
    assert.equal(lette.scarti.length, 1);
    assert.match(lette.scarti[0].motivo, /JSON/);
  } finally {
    await a.pulisci();
  }
});

test("scrivere un'icona e rileggerla la conserva, e il file è JSON leggibile", async () => {
  const a = await ambiente();
  try {
    const scelta = ICONE.scenario[2].id; // «dado»
    await scriviIcona({ dimensione: "scenario", icona: scelta, dirs: a.dirs });

    // rilettura dallo stesso oggetto
    const lette = await leggiImpostazioni(a.dirs);
    assert.equal(lette.impostazioni.icone.scenario, scelta);
    assert.equal(lette.mancante, false);
    assert.deepEqual(lette.scarti, []);

    // il file su disco è JSON e porta la versione
    const suDisco = JSON.parse(await a.leggiFile());
    assert.equal(suDisco.versione, 1);
    assert.equal(suDisco.icone.scenario, scelta);

    // le altre dimensioni restano ai default
    assert.equal(lette.impostazioni.icone.reality, ICONA_PREDEFINITA.reality);

    // la forma breve
    assert.equal((await iconeCorrenti(a.dirs)).scenario, scelta);
  } finally {
    await a.pulisci();
  }
});

test("due scritture si accodano e non si sovrascrivono", async () => {
  const a = await ambiente();
  try {
    await Promise.all([
      scriviIcona({ dimensione: "reality", icona: ICONE.reality[1].id, dirs: a.dirs }),
      scriviIcona({ dimensione: "decision", icona: ICONE.decision[1].id, dirs: a.dirs }),
    ]);
    const lette = await leggiImpostazioni(a.dirs);
    assert.equal(lette.impostazioni.icone.reality, ICONE.reality[1].id);
    assert.equal(lette.impostazioni.icone.decision, ICONE.decision[1].id);
  } finally {
    await a.pulisci();
  }
});

test("rifiuta un'icona fuori dal set curato, e non scrive nulla", async () => {
  const a = await ambiente();
  try {
    await assert.rejects(
      () => scriviIcona({ dimensione: "reality", icona: "emoji-libera", dirs: a.dirs }),
      (e: unknown) => e instanceof IconaNonAmmessa
    );
    // anche un'icona valida ma di un'altra dimensione è rifiutata
    await assert.rejects(
      () => scriviIcona({ dimensione: "problem", icona: "cubo", dirs: a.dirs }),
      (e: unknown) => e instanceof IconaNonAmmessa
    );
    // il file non è stato creato: il rifiuto non lascia un default scritto al posto del valore
    await assert.rejects(async () => a.leggiFile(), (e: unknown) => (e as NodeJS.ErrnoException).code === "ENOENT");
  } finally {
    await a.pulisci();
  }
});

test("il ripristino riporta tutte le dimensioni ai default", async () => {
  const a = await ambiente();
  try {
    await scriviIcona({ dimensione: "reality", icona: ICONE.reality[3].id, dirs: a.dirs });
    await scriviIcona({ dimensione: "decision", icona: ICONE.decision[4].id, dirs: a.dirs });
    const dopo = await ripristinaIcone(a.dirs);
    assert.deepEqual(dopo.icone, iconePredefinite());
    const lette = await leggiImpostazioni(a.dirs);
    assert.deepEqual(lette.impostazioni.icone, iconePredefinite());
  } finally {
    await a.pulisci();
  }
});

test("normalizzaIcone è tollerante e restituisce sempre un set completo", () => {
  const { icone, scarti } = normalizzaIcone(null);
  assert.deepEqual(icone, iconePredefinite());
  assert.deepEqual(scarti, []);

  const rotto = normalizzaIcone({ reality: "boh", context: ICONE.context[2].id });
  assert.equal(rotto.icone.context, ICONE.context[2].id);
  assert.equal(rotto.icone.reality, ICONA_PREDEFINITA.reality);
  assert.equal(rotto.scarti.length, 1);

  const nonOggetto = normalizzaIcone(["a", "b"]);
  assert.equal(nonOggetto.scarti.length, 1);
  assert.deepEqual(nonOggetto.icone, iconePredefinite());
});
