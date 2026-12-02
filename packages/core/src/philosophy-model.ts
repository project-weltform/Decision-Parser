/** Modello a grafo per teorie filosofiche, distinto dal modello decisionale Ragio. */

export type PhilosophyElementKind =
  | "contesto"
  | "fatto"
  | "scenario"
  | "concetto"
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
  title: string;
  url: string | null;
}

export interface PhilosophyElement {
  id: string;
  kind: PhilosophyElementKind;
  text: string | null;
  assertionKind: PhilosophyAssertionKind | null;
  status: string | null;
  sources: PhilosophySource[];
  line: number;
}

export interface PhilosophyRelation {
  kind: PhilosophyRelationKind;
  from: string;
  to: string;
  line: number;
}

export interface PhilosophyDocument {
  title: string | null;
  scope: string | null;
  elements: PhilosophyElement[];
  relations: PhilosophyRelation[];
}
