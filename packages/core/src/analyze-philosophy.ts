import type { Ragionamento } from "./model.js";

export interface PhilosophyFinding {
  code: "argomento_senza_premesse" | "assunzione_non_integrata" | "copertura_risposta_non_dichiarata";
  title: string;
  detail: string;
  elementIds: string[];
}

/**
 * Rileva lacune esplicite nel grafo filosofico. Non valuta la verità delle
 * premesse né la validità semantica degli argomenti.
 */
export function analyzePhilosophy(ragionamento: Ragionamento): PhilosophyFinding[] {
  if (ragionamento.profilo !== "filosofia") return [];

  const findings: PhilosophyFinding[] = [];
  const relations = ragionamento.relazioniFilosofiche ?? [];
  const elementi = new Map(ragionamento.elementi.map((element) => [element.id, element]));
  const relazioni = (kind: NonNullable<Ragionamento["relazioniFilosofiche"]>[number]["tipo"]) =>
    relations.filter((relation) => relation.tipo === kind);

  for (const support of relazioni("sostiene")) {
    const argument = elementi.get(support.da);
    if (argument?.natura !== "argomento") continue;
    const premises = relazioni("premessa_di").filter((relation) => relation.a === argument.id);
    if (premises.length === 0) {
      findings.push({
        code: "argomento_senza_premesse",
        title: "Argomento senza premesse collegate",
        detail: `L'argomento sostiene «${support.a}», ma non ha relazioni «premessa_di» in ingresso.`,
        elementIds: [argument.id, support.a],
      });
    }

    const assumptions = relazioni("presuppone").filter(
      (relation) => relation.da === support.a && elementi.get(relation.a)?.natura === "assunzione"
    );
    for (const assumption of assumptions) {
      if (premises.some((relation) => relation.da === assumption.a)) continue;
      findings.push({
        code: "assunzione_non_integrata",
        title: "Assunzione non collegata all'argomento",
        detail: `La tesi presuppone «${assumption.a}», ma l'assunzione non è dichiarata come premessa di «${argument.id}».`,
        elementIds: [assumption.a, argument.id, support.a],
      });
    }
  }

  const casesForThesis = new Map<string, string[]>();
  for (const relation of relazioni("mette_alla_prova")) {
    if (elementi.get(relation.da)?.natura !== "caso") continue;
    const cases = casesForThesis.get(relation.a) ?? [];
    cases.push(relation.da);
    casesForThesis.set(relation.a, cases);
  }

  for (const reply of relazioni("risponde_a")) {
    if (elementi.get(reply.da)?.natura !== "risposta") continue;
    const objection = elementi.get(reply.a);
    if (objection?.natura !== "obiezione") continue;
    const relatedTheses = relazioni("contesta")
      .filter((relation) => relation.da === objection.id)
      .map((relation) => relation.a)
      .filter((thesis) => casesForThesis.has(thesis));
    const cases = relatedTheses.flatMap((thesis) => casesForThesis.get(thesis) ?? []);
    const explicitlyCovered = new Set(
      relazioni("risponde_a").filter((relation) => relation.da === reply.da).map((relation) => relation.a)
    );
    for (const thoughtCase of cases) {
      if (explicitlyCovered.has(thoughtCase)) continue;
      findings.push({
        code: "copertura_risposta_non_dichiarata",
        title: "Copertura della risposta da chiarire",
        detail: `La risposta è collegata all'obiezione, ma non dichiara se affronta anche il caso «${thoughtCase}» che mette alla prova la tesi.`,
        elementIds: [reply.da, objection.id, thoughtCase],
      });
    }
  }

  return findings;
}
