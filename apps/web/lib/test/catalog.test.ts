import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "@ragio/core";
import { riassumi } from "../catalog.ts";

test("il catalogo riassume i contatori filosofici senza usare i conteggi decisionali", () => {
  const parsed = parse(`filosofia "Contatori"
elemento tesi_collegata :: tesi
elemento tesi_senza_argomento :: tesi
elemento argomento :: argomento
elemento premessa_descrittiva :: premessa
  natura descrittiva
elemento obiezione_isolata :: obiezione
elemento fatto_senza_fonte :: fatto
elemento concetto_isolato :: concetto
relazione sostiene argomento -> tesi_collegata
relazione premessa_di premessa_descrittiva -> argomento
`);
  assert.ok(parsed.ok);

  const caso = riassumi(
    {
      id: "contatori",
      file: "contatori.ragio",
      cartella: "",
      nome: "contatori",
      percorsoAssoluto: "/cases/contatori.ragio",
    },
    parsed
  );

  assert.equal(caso.elementi, 7);
  assert.equal(caso.relazioni, 2);
  assert.equal(caso.rilieviStrutturali, 1);
  assert.equal(caso.promemoria, 6);
  assert.equal(caso.obiezioniTeoriche, 1);
  assert.equal(caso.reperti, 0);
  assert.equal(caso.stantii, 0);
});
