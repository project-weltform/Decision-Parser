/** Modello a grafo per teorie filosofiche, distinto dal modello decisionale Ragio. */

export type PhilosophyElementKind =
  | "contesto"
  | "fatto"
  | "scenario"
  | "concetto"
  | "metodo"
  | "assunzione"
  | "tesi"
  | "premessa"
  | "argomento"
  | "obiezione"
  | "risposta"
  | "conseguenza"
  | "caso";

export type PhilosophyAssertionKind =
  | "descrittiva"
  | "normativa"
  | "definitoria"
  | "metafisica"
  | "epistemica"
  | "valutativa";

export type PhilosophyReconstructionStatus = "ricostruzione" | "attribuita";

export type PhilosophyCaseForm = "storico" | "schematico" | "esperimento_mentale";

export type PhilosophyRelationOutcome = "aperta" | "attenuata" | "superata" | "non_valutata";

export type PhilosophyRelationStrength = "forte" | "debole" | "contestata";

export type PhilosophyRelationKind =
  | "definisce"
  | "presuppone"
  | "premessa_di"
  | "sostiene"
  | "contesta"
  | "risponde_a"
  | "affronta"
  | "illustra"
  | "mette_alla_prova"
  | "collocata_in"
  | "produce"
  | "variante_di";

export interface PhilosophySource {
  id: string;
  title: string;
  url: string | null;
}

export interface PhilosophyAnchor {
  sourceId: string;
  quote: string | null;
  locator: string | null;
}

export interface PhilosophyElement {
  id: string;
  kind: PhilosophyElementKind;
  text: string | null;
  assertionKind: PhilosophyAssertionKind | null;
  reconstructionStatus: PhilosophyReconstructionStatus | null;
  attributedTo: string | null;
  caseForm: PhilosophyCaseForm | null;
  note: string | null;
  sources: PhilosophySource[];
  anchors: PhilosophyAnchor[];
  line: number;
}

export interface PhilosophyRelation {
  kind: PhilosophyRelationKind;
  from: string;
  to: string;
  outcome: PhilosophyRelationOutcome | null;
  strength: PhilosophyRelationStrength | null;
  line: number;
}

export interface PhilosophyDocument {
  title: string | null;
  scope: string | null;
  elements: PhilosophyElement[];
  relations: PhilosophyRelation[];
}
