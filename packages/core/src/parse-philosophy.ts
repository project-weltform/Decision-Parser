// Parser e normalizzazione del formato filosofico a grafo.

import { parse as pegParse } from "./philosophy-grammar.js";
import { stripComments, type Diagnostic } from "./parse.js";
import type {
  PhilosophyAssertionKind,
  PhilosophyDocument,
  PhilosophyElement,
  PhilosophyElementKind,
  PhilosophyRelation,
  PhilosophyRelationKind,
  PhilosophySource,
} from "./philosophy-model.js";
import type { ParseFailure, RawPegError } from "./errors.js";

interface AstField {
  t: "dice" | "natura" | "stato" | "fonte";
  v: string;
  url?: string | null;
  line: number;
}

interface AstElement {
  kind: "elemento";
  id: string;
  tipo: PhilosophyElementKind;
  campi: AstField[];
  line: number;
}

interface AstTitle {
  kind: "filosofia";
  titolo: string;
  line: number;
}

interface AstScope {
  kind: "ambito";
  testo: string;
  line: number;
}

interface AstRelation {
  kind: "relazione";
  tipo: PhilosophyRelationKind;
  da: string;
  a: string;
  line: number;
}

interface PhilosophyAst {
  items: Array<AstTitle | AstScope | AstElement | AstRelation>;
}

export type PhilosophyParseResult =
  | { ok: true; filosofia: PhilosophyDocument; avvisi: Diagnostic[] }
  | { ok: false; errore: ParseFailure };

function failure(error: RawPegError, source: string): ParseFailure {
  const start = error.location?.start ?? { offset: 0, line: 1, column: 1 };
  const lines = source.split("\n");
  return {
    line: start.line,
    column: start.column,
    offset: start.offset,
    message: `Sintassi filosofica non valida alla riga ${start.line}.`,
    lineText: lines[start.line - 1] ?? "",
    hint: 'Usa «filosofia "titolo"», dichiarazioni «elemento id :: tipo» e relazioni esplicite.',
  };
}

export function parsePhilosophy(source: string): PhilosophyParseResult {
  let ast: PhilosophyAst;
  try {
    ast = pegParse(stripComments(source.replace(/\r\n/g, "\n"))) as PhilosophyAst;
  } catch (error) {
    return { ok: false, errore: failure(error as RawPegError, source) };
  }

  const filosofia: PhilosophyDocument = {
    title: null,
    scope: null,
    elements: [],
    relations: [],
  };
  const avvisi: Diagnostic[] = [];
  const ids = new Set<string>();
  const declaredRelations: PhilosophyRelation[] = [];
  const seenRelations = new Set<string>();
  let titoloDichiarato = false;
  let ambitoDichiarato = false;

  for (const item of ast.items) {
    if (item.kind === "filosofia") {
      if (titoloDichiarato) {
        avvisi.push({ code: "duplicato_filosofia", message: "Titolo della filosofia dichiarato più volte.", line: item.line });
      } else {
        filosofia.title = item.titolo ?? null;
        titoloDichiarato = true;
      }
      continue;
    }
    if (item.kind === "ambito") {
      if (ambitoDichiarato) {
        avvisi.push({ code: "duplicato_ambito", message: "Ambito dichiarato più volte.", line: item.line });
      } else {
        filosofia.scope = item.testo ?? null;
        ambitoDichiarato = true;
      }
      continue;
    }
    if (item.kind === "relazione") {
      declaredRelations.push({ kind: item.tipo, from: item.da, to: item.a, line: item.line });
      continue;
    }

    if (ids.has(item.id)) {
      avvisi.push({ code: "id_duplicato", message: `L'identificatore «${item.id}» è dichiarato più volte.`, line: item.line });
      continue;
    }
    ids.add(item.id);
    const element: PhilosophyElement = {
      id: item.id,
      kind: item.tipo,
      text: null,
      assertionKind: null,
      status: null,
      sources: [],
      line: item.line,
    };
    const campiSingoli = new Set<AstField["t"]>();
    for (const field of item.campi) {
      if (field.t !== "fonte" && campiSingoli.has(field.t)) {
        avvisi.push({
          code: "campo_duplicato",
          message: `Il campo «${field.t}» è dichiarato più volte per «${item.id}»; viene mantenuto l'ultimo valore.`,
          line: field.line,
        });
      }
      if (field.t !== "fonte") campiSingoli.add(field.t);

      switch (field.t) {
        case "dice":
          element.text = field.v;
          break;
        case "natura":
          element.assertionKind = field.v as PhilosophyAssertionKind;
          break;
        case "stato":
          element.status = field.v;
          break;
        case "fonte":
          element.sources.push({ title: field.v, url: field.url ?? null } satisfies PhilosophySource);
          break;
      }
    }
    filosofia.elements.push(element);
  }

  for (const relation of declaredRelations) {
    if (!ids.has(relation.from) || !ids.has(relation.to)) {
      const missing = [relation.from, relation.to].filter((id) => !ids.has(id));
      avvisi.push({
        code: "riferimento_inesistente",
        message: `La relazione «${relation.kind}» usa identificatori non dichiarati: ${missing.join(", ")}.`,
        line: relation.line,
      });
      continue;
    }
    const key = `${relation.kind}\0${relation.from}\0${relation.to}`;
    if (seenRelations.has(key)) {
      avvisi.push({
        code: "relazione_duplicata",
        message: `La relazione «${relation.kind} ${relation.from} -> ${relation.to}» è dichiarata più volte.`,
        line: relation.line,
      });
    } else {
      seenRelations.add(key);
    }
    filosofia.relations.push(relation);
  }

  return { ok: true, filosofia, avvisi };
}
