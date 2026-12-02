import type { PhilosophyElementKind, PhilosophyRelationKind } from "./philosophy-model.js";

export interface PhilosophyRelationContract {
  meaning: string;
  from: readonly PhilosophyElementKind[];
  to: readonly PhilosophyElementKind[];
}

export const PHILOSOPHY_RELATION_CONTRACTS: Record<PhilosophyRelationKind, PhilosophyRelationContract> = {
  definisce: {
    meaning: "Il concetto chiarisce il contenuto di un concetto, una tesi o una premessa.",
    from: ["concetto"],
    to: ["concetto", "tesi", "premessa"],
  },
  presuppone: {
    meaning: "La tesi o l'argomento assume come dato un concetto, metodo, assunzione, premessa o fatto.",
    from: ["tesi", "argomento"],
    to: ["concetto", "metodo", "assunzione", "premessa", "fatto"],
  },
  premessa_di: {
    meaning: "La premessa, assunzione o affermazione fattuale è usata dall'argomento.",
    from: ["premessa", "assunzione", "fatto"],
    to: ["argomento"],
  },
  sostiene: {
    meaning: "L'argomento offre sostegno a una tesi, senza implicarne la validità conclusiva.",
    from: ["argomento"],
    to: ["tesi"],
  },
  contesta: {
    meaning: "L'obiezione mette in discussione una tesi, un argomento o una premessa.",
    from: ["obiezione"],
    to: ["tesi", "argomento", "premessa"],
  },
  risponde_a: {
    meaning: "La risposta replica a una specifica obiezione.",
    from: ["risposta"],
    to: ["obiezione"],
  },
  affronta: {
    meaning: "La risposta dichiara di affrontare uno specifico caso o scenario.",
    from: ["risposta"],
    to: ["caso", "scenario"],
  },
  illustra: {
    meaning: "Un esempio, fatto, scenario o concetto rende più chiaro un elemento di destinazione.",
    from: ["concetto", "fatto", "scenario", "caso"],
    to: ["tesi", "premessa", "argomento", "obiezione", "caso"],
  },
  mette_alla_prova: {
    meaning: "Un caso o scenario è usato per esaminare una tesi o un argomento.",
    from: ["caso", "scenario"],
    to: ["tesi", "argomento"],
  },
  collocata_in: {
    meaning: "Una tesi, argomento, concetto o metodo è collocato in un contesto.",
    from: ["tesi", "argomento", "concetto", "metodo"],
    to: ["contesto"],
  },
  produce: {
    meaning: "Una tesi, argomento o metodo implica o propone una conseguenza.",
    from: ["tesi", "argomento", "metodo"],
    to: ["conseguenza"],
  },
  variante_di: {
    meaning: "Una tesi è presentata come variante di un'altra tesi.",
    from: ["tesi"],
    to: ["tesi"],
  },
};

export function isPhilosophyRelationCompatible(
  relationKind: PhilosophyRelationKind,
  fromKind: PhilosophyElementKind,
  toKind: PhilosophyElementKind
): boolean {
  const contract = PHILOSOPHY_RELATION_CONTRACTS[relationKind];
  return contract.from.includes(fromKind) && contract.to.includes(toKind);
}
