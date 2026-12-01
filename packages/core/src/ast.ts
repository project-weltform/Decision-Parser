// Albero sintattico prodotto dal parser (forma grezza, uno a uno con il testo).

import type { GradoSostegno, Natura, TipoCaso } from "./model.js";

export interface AstRagionamento { kind: "ragionamento"; titolo: string; line: number }
export interface AstTipo { kind: "tipo"; tipo: TipoCaso; line: number }
export interface AstCaso { kind: "caso"; caso: string; line: number }
export interface AstDecisore { kind: "decisore"; id: string; nome: string; line: number }
export interface AstInteressato { kind: "interessato"; id: string; nome: string; line: number }
export interface AstDocumento {
  kind: "documento";
  id: string;
  titolo: string;
  url: string | null;
  line: number;
}

/** Un campo come è stato scritto, prima della fusione nel modello. */
export interface AstCampo {
  /** nome canonico del campo: dice, fonte, dipendeDa, sostegno, valuta, scartata, di, adottata, tocca, obietta, rispondeA, replica */
  t: string;
  v: unknown;
  url?: string | null;
  line: number;
}

export interface AstElemento {
  kind: "elemento";
  id: string;
  natura: Natura;
  campi: AstCampo[];
  line: number;
}

export type AstItem =
  | AstRagionamento
  | AstTipo
  | AstCaso
  | AstDecisore
  | AstInteressato
  | AstDocumento
  | AstElemento;

export interface AstDocumento_Radice {
  items: AstItem[];
}

export type { GradoSostegno };
