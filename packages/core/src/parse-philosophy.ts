// Parser e normalizzazione del formato filosofico a grafo.

import { parse as pegParse } from "./philosophy-grammar.js";
import { stripComments, type Diagnostic } from "./parse.js";
import { isPhilosophyRelationCompatible, PHILOSOPHY_RELATION_CONTRACTS } from "./philosophy-semantics.js";
import type {
  PhilosophyAssertionKind,
  PhilosophyAnchor,
  PhilosophyCaseForm,
  PhilosophyDocument,
  PhilosophyElement,
  PhilosophyElementKind,
  PhilosophyReconstructionStatus,
  PhilosophyRelation,
  PhilosophyRelationKind,
  PhilosophyRelationOutcome,
  PhilosophyRelationStrength,
  PhilosophySource,
} from "./philosophy-model.js";
import type { ParseFailure, RawPegError } from "./errors.js";

type AstField =
  | { t: "dice" | "stato" | "nota" | "attribuita_a"; v: string; line: number }
  | { t: "natura"; v: PhilosophyAssertionKind; line: number }
  | { t: "statuto"; v: PhilosophyReconstructionStatus; line: number }
  | { t: "forma_caso"; v: PhilosophyCaseForm; line: number }
  | { t: "fonte"; id: string | null; v: string; url: string | null; line: number }
  | { t: "ancora"; sourceId: string; quote: string | null; locator: string | null; line: number };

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
  metadati: Array<
    | { t: "esito"; v: PhilosophyRelationOutcome }
    | { t: "forza"; v: PhilosophyRelationStrength }
  >;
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

function idFonteAutomatico(elementId: string, title: string, usati: Set<string>, riservati: Set<string>): string {
  const slug = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "") || "fonte";
  const base = `${elementId}_fonte_${slug}`;
  let id = base;
  let suffisso = 2;
  while (usati.has(id) || riservati.has(id)) id = `${base}_${suffisso++}`;
  return id;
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
  const elementKinds = new Map<string, PhilosophyElementKind>();
  const declaredRelations: PhilosophyRelation[] = [];
  const seenRelations = new Set<string>();
  const fontiUsate = new Set<string>();
  const idsFonteRiservati = new Set(
    ast.items.flatMap((item) =>
      item.kind === "elemento"
        ? item.campi.flatMap((field) => field.t === "fonte" && field.id ? [field.id] : [])
        : []
    )
  );
  const idsFonteDuplicati = new Set<string>();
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
      let outcome: PhilosophyRelationOutcome | null = null;
      let strength: PhilosophyRelationStrength | null = null;
      const seenMetadata = new Set<string>();
      for (const metadata of item.metadati) {
        if (seenMetadata.has(metadata.t)) {
          avvisi.push({
            code: "metadato_relazione_duplicato",
            message: `Il metadato «${metadata.t}» è dichiarato più volte nella relazione «${item.tipo} ${item.da} -> ${item.a}»; viene mantenuto l'ultimo valore.`,
            line: item.line,
          });
        }
        seenMetadata.add(metadata.t);
        if (metadata.t === "esito") outcome = metadata.v;
        else strength = metadata.v;
      }
      if (outcome !== null && item.tipo !== "risponde_a" && item.tipo !== "mette_alla_prova") {
        avvisi.push({
          code: "esito_relazione_non_compatibile",
          message: `Il metadato «esito» è previsto per «risponde_a» e «mette_alla_prova», non per «${item.tipo}».`,
          line: item.line,
        });
      }
      if (strength !== null && item.tipo !== "sostiene" && item.tipo !== "contesta") {
        avvisi.push({
          code: "forza_relazione_non_compatibile",
          message: `Il metadato «forza» è previsto per «sostiene» e «contesta», non per «${item.tipo}».`,
          line: item.line,
        });
      }
      declaredRelations.push({
        kind: item.tipo,
        from: item.da,
        to: item.a,
        outcome,
        strength,
        line: item.line,
      });
      continue;
    }

    if (ids.has(item.id)) {
      avvisi.push({ code: "id_duplicato", message: `L'identificatore «${item.id}» è dichiarato più volte.`, line: item.line });
      continue;
    }
    ids.add(item.id);
    elementKinds.set(item.id, item.tipo);
    const element: PhilosophyElement = {
      id: item.id,
      kind: item.tipo,
      text: null,
      assertionKind: null,
      reconstructionStatus: null,
      attributedTo: null,
      caseForm: null,
      note: null,
      sources: [],
      anchors: [],
      line: item.line,
    };
    const campiSingoli = new Set<string>();
    for (const field of item.campi) {
      const campo = field.t === "stato" || field.t === "nota" ? "nota" : field.t;
      if (campo !== "fonte" && campo !== "ancora" && campiSingoli.has(campo)) {
        avvisi.push({
          code: "campo_duplicato",
          message: `Il campo «${campo}» è dichiarato più volte per «${item.id}»; viene mantenuto l'ultimo valore.`,
          line: field.line,
        });
      }
      if (campo !== "fonte" && campo !== "ancora") campiSingoli.add(campo);

      switch (field.t) {
        case "dice":
          element.text = field.v;
          break;
        case "natura":
          element.assertionKind = field.v;
          break;
        case "statuto":
          element.reconstructionStatus = field.v;
          break;
        case "attribuita_a":
          element.attributedTo = field.v;
          break;
        case "forma_caso":
          element.caseForm = field.v;
          if (item.tipo !== "caso") {
            avvisi.push({
              code: "forma_caso_su_non_caso",
              message: `Il campo «forma_caso» è previsto per gli elementi di tipo «caso», non per «${item.id}».`,
              line: field.line,
            });
          }
          break;
        case "nota":
        case "stato":
          element.note = field.v;
          break;
        case "fonte": {
          const id = field.id ?? idFonteAutomatico(item.id, field.v, fontiUsate, idsFonteRiservati);
          if (fontiUsate.has(id)) {
            idsFonteDuplicati.add(id);
            avvisi.push({
              code: "id_fonte_duplicato",
              message: `L'identificatore della fonte «${id}» è dichiarato più volte.`,
              line: field.line,
            });
          }
          fontiUsate.add(id);
          element.sources.push({ id, title: field.v, url: field.url });
          break;
        }
        case "ancora": {
          const anchor: PhilosophyAnchor = {
            sourceId: field.sourceId,
            quote: field.quote,
            locator: field.locator,
          };
          element.anchors.push(anchor);
          break;
        }
      }
    }
    if (element.reconstructionStatus === "attribuita" && !element.attributedTo) {
      avvisi.push({
        code: "attribuzione_senza_autore",
        message: `L'elemento «${item.id}» è marcato come attribuito ma non dichiara «attribuita_a».`,
        line: item.line,
      });
    }
    if (element.attributedTo && element.reconstructionStatus !== "attribuita") {
      avvisi.push({
        code: "autore_senza_statuto",
        message: `L'elemento «${item.id}» dichiara «attribuita_a» ma non «statuto attribuita».`,
        line: item.line,
      });
    }
    filosofia.elements.push(element);
  }

  for (const element of filosofia.elements) {
    for (const anchor of element.anchors) {
      if (!fontiUsate.has(anchor.sourceId)) {
        avvisi.push({
          code: "fonte_ancora_inesistente",
          message: `L'ancora di «${element.id}» fa riferimento alla fonte non dichiarata «${anchor.sourceId}».`,
          line: element.line,
        });
      } else if (idsFonteDuplicati.has(anchor.sourceId)) {
        avvisi.push({
          code: "fonte_ancora_ambigua",
          message: `L'ancora di «${element.id}» fa riferimento all'identificatore duplicato «${anchor.sourceId}».`,
          line: element.line,
        });
      }
    }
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
    const fromKind = elementKinds.get(relation.from);
    const toKind = elementKinds.get(relation.to);
    if (fromKind && toKind && !isPhilosophyRelationCompatible(relation.kind, fromKind, toKind)) {
      const contract = PHILOSOPHY_RELATION_CONTRACTS[relation.kind];
      avvisi.push({
        code: "relazione_tipizzata_non_compatibile",
        message:
          `La relazione «${relation.kind} ${relation.from} -> ${relation.to}» collega ` +
          `«${fromKind}» a «${toKind}», ma richiede ` +
          `«${contract.from.join(" / ")}» -> «${contract.to.join(" / ")}».`,
        line: relation.line,
      });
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
