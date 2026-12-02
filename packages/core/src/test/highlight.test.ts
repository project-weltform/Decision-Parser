import { test } from "node:test";
import assert from "node:assert/strict";
import { highlight } from "../highlight.js";

test("distingue struttura, campi, relazioni e tipi senza alterare il testo", () => {
  const source = `filosofia "Teoria"
elemento tesi :: tesi
  dice "La tesi."
relazione risponde_a risposta -> obiezione esito aperta
relazione sostiene argomento -> tesi forza debole
`;
  const tokens = highlight(source);
  const classiPerTesto = new Map(tokens.map(({ cls, text }) => [text, cls]));

  assert.equal(classiPerTesto.get("filosofia"), "struttura");
  assert.equal(classiPerTesto.get("elemento"), "struttura");
  assert.equal(classiPerTesto.get("dice"), "campo");
  assert.equal(classiPerTesto.get("relazione"), "struttura");
  assert.equal(classiPerTesto.get("sostiene"), "relazione");
  assert.equal(classiPerTesto.get("esito"), "campo");
  assert.equal(classiPerTesto.get("forza"), "campo");
  assert.equal(classiPerTesto.get("aperta"), "relazione");
  assert.equal(classiPerTesto.get("debole"), "relazione");
  assert.equal(classiPerTesto.get("->"), "relazione");
  assert.equal(classiPerTesto.get("tesi"), "tipo");
  assert.equal(classiPerTesto.get('"La tesi."'), "stringa");
  assert.equal(tokens.map(({ text }) => text).join(""), source);
});
