import type { Ragionamento } from "./model.js";

export interface PhilosophyFinding {
  code:
    | "elemento_isolato"
    | "tesi_senza_argomento"
    | "argomento_non_collegato"
    | "argomento_senza_premesse"
    | "assunzione_non_integrata"
    | "obiezione_senza_risposta"
    | "risposta_con_esito_non_conclusivo"
    | "copertura_risposta_non_dichiarata"
    | "fatto_senza_fonte";
  title: string;
  detail: string;
  elementIds: string[];
  category: "strutturale" | "promemoria";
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

  const supportRelations = relazioni("sostiene");
  const premiseRelations = relazioni("premessa_di");
  const supportedTheses = new Set(
    supportRelations
      .filter((relation) => elementi.get(relation.da)?.natura === "argomento")
      .map((relation) => relation.a)
  );
  const connectedArguments = new Set(
    supportRelations
      .filter((relation) => elementi.get(relation.da)?.natura === "argomento")
      .map((relation) => relation.da)
  );
  const argumentsWithPremises = new Set(
    premiseRelations
      .filter((relation) => elementi.get(relation.a)?.natura === "argomento")
      .map((relation) => relation.a)
  );

  for (const element of ragionamento.elementi) {
    const connected = relations.some((relation) => relation.da === element.id || relation.a === element.id);
    if (!connected) {
      findings.push({
        code: "elemento_isolato",
        title: "Elemento senza relazioni",
        detail: `«${element.id}» non è collegato ad altri elementi nel grafo.`,
        elementIds: [element.id],
        category: "promemoria",
      });
    }

    if (element.natura === "tesi" && !supportedTheses.has(element.id)) {
      findings.push({
        code: "tesi_senza_argomento",
        title: "Tesi senza argomento collegato",
        detail: `La tesi «${element.id}» non è raggiunta da una relazione «sostiene» proveniente da un argomento.`,
        elementIds: [element.id],
        category: "strutturale",
      });
    }

    if (element.natura === "argomento") {
      if (!connectedArguments.has(element.id)) {
        findings.push({
          code: "argomento_non_collegato",
          title: "Argomento senza tesi sostenuta",
          detail: `L'argomento «${element.id}» non è collegato a una tesi tramite «sostiene».`,
          elementIds: [element.id],
          category: "strutturale",
        });
      }

      if (!argumentsWithPremises.has(element.id)) {
        findings.push({
          code: "argomento_senza_premesse",
          title: "Argomento senza premesse collegate",
          detail: `L'argomento «${element.id}» non ha relazioni «premessa_di» in ingresso.`,
          elementIds: [element.id],
          category: "strutturale",
        });
      }
    }

    if (
      (element.natura === "fatto" || (element.natura === "premessa" && element.naturaEnunciato === "descrittiva")) &&
      (element.fonti?.length ?? (element.fonte ? 1 : 0)) === 0
    ) {
      findings.push({
        code: "fatto_senza_fonte",
        title: "Fonte non dichiarata",
        detail: `«${element.id}» è un'affermazione fattuale o descrittiva senza una fonte collegata.`,
        elementIds: [element.id],
        category: "promemoria",
      });
    }
  }

  for (const support of supportRelations) {
    const argument = elementi.get(support.da);
    if (argument?.natura !== "argomento") continue;
    const premises = premiseRelations.filter((relation) => relation.a === argument.id);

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
        category: "strutturale",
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

  const thesesByObjection = new Map<string, Set<string>>();
  for (const challenge of relazioni("contesta")) {
    if (elementi.get(challenge.da)?.natura !== "obiezione") continue;
    const theses = thesesByObjection.get(challenge.da) ?? new Set<string>();
    theses.add(challenge.a);
    thesesByObjection.set(challenge.da, theses);
  }

  for (const [objectionId, theses] of thesesByObjection) {
    const replies = relazioni("risponde_a").filter(
      (relation) => relation.a === objectionId && elementi.get(relation.da)?.natura === "risposta"
    );
    for (const reply of replies) {
      if (reply.outcome === null || reply.outcome === undefined || reply.outcome === "superata") continue;
      findings.push({
        code: "risposta_con_esito_non_conclusivo",
        title: "Esito della risposta da rivedere",
        detail: `La risposta «${reply.da}» è collegata all'obiezione, ma il suo esito è marcato «${reply.outcome}».`,
        elementIds: [reply.da, objectionId],
        category: "promemoria",
      });
    }
    if (replies.length === 0) {
      findings.push({
        code: "obiezione_senza_risposta",
        title: "Obiezione senza risposta dichiarata",
        detail: `L'obiezione «${objectionId}» non è collegata a una risposta.`,
        elementIds: [objectionId, ...theses],
        category: "strutturale",
      });
    }

    const cases = new Set([...theses].flatMap((thesis) => casesForThesis.get(thesis) ?? []));
    for (const reply of replies) {
      const explicitlyCovered = new Set(
        relazioni("affronta")
          .filter((relation) => relation.da === reply.da)
          .map((relation) => relation.a)
      );
      for (const thoughtCase of cases) {
        if (explicitlyCovered.has(thoughtCase)) continue;
        findings.push({
          code: "copertura_risposta_non_dichiarata",
          title: "Copertura della risposta da chiarire",
          detail: `La risposta è collegata all'obiezione, ma non dichiara se affronta anche il caso «${thoughtCase}» che mette alla prova la tesi.`,
          elementIds: [reply.da, objectionId, thoughtCase],
          category: "strutturale",
        });
      }
    }
  }

  return findings;
}
