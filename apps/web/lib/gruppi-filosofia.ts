import type { Dimensione, Natura } from "@ragio/core";

export type GruppoFilosoficoId =
  | "contesto-fatti"
  | "concetti-premesse"
  | "tesi-argomenti"
  | "obiezioni-risposte"
  | "scenari-casi";

export const GRUPPI_FILOSOFICI: {
  id: GruppoFilosoficoId;
  nome: string;
  dimensioneIcona: Dimensione;
  descrizione: string;
}[] = [
  {
    id: "contesto-fatti",
    nome: "contesto e fatti",
    dimensioneIcona: "context",
    descrizione: "collocazione, fatti e condizioni di sfondo",
  },
  {
    id: "concetti-premesse",
    nome: "concetti, metodi e premesse",
    dimensioneIcona: "reality",
    descrizione: "significati, metodi, assunzioni e premesse",
  },
  {
    id: "tesi-argomenti",
    nome: "tesi e argomenti",
    dimensioneIcona: "problem",
    descrizione: "affermazioni centrali e ragioni a loro sostegno",
  },
  {
    id: "obiezioni-risposte",
    nome: "obiezioni e risposte",
    dimensioneIcona: "decision",
    descrizione: "critiche, repliche e controversie",
  },
  {
    id: "scenari-casi",
    nome: "scenari, casi e conseguenze",
    dimensioneIcona: "scenario",
    descrizione: "esempi, esperimenti mentali e implicazioni",
  },
];

export const GRUPPO_FILOSOFICO_PER_NATURA: Record<Natura, GruppoFilosoficoId> = {
  entita: "contesto-fatti",
  relazione: "contesto-fatti",
  assunzione: "concetti-premesse",
  condizione: "contesto-fatti",
  perimetro: "contesto-fatti",
  scenario: "scenari-casi",
  criticita: "tesi-argomenti",
  obiettivo: "tesi-argomenti",
  vincolo: "tesi-argomenti",
  alternativa: "tesi-argomenti",
  conseguenza: "scenari-casi",
  contesto: "contesto-fatti",
  fatto: "contesto-fatti",
  concetto: "concetti-premesse",
  metodo: "concetti-premesse",
  tesi: "tesi-argomenti",
  premessa: "concetti-premesse",
  argomento: "tesi-argomenti",
  obiezione: "obiezioni-risposte",
  risposta: "obiezioni-risposte",
  caso: "scenari-casi",
};
