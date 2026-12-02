// Printer canonico: modello → testo.
//
// Il round-trip è testo → albero → testo. Perché sia stabile in entrambi i
// versi, il printer canonico serializza il MODELLO NORMALIZZATO (non l'albero
// riga per riga): qualunque sia l'ordine con cui l'autore ha scritto gli
// elementi e i campi, l'output ha un ordine fisso — le dimensioni
// nell'ordine Reality, Context, Scenario, Problem, Decision, e dentro ogni
// dimensione gli elementi nell'ordine in cui compaiono nel modello.
//
// Il contratto verificato dai test è:
//
//     parse(print(m)) → m      (nessuna perdita di informazione)
//     print(parse(print(m))) === print(m)   (punto fisso)

import {
  DIMENSIONI,
  type Dimensione,
  type Elemento,
  type Ragionamento,
} from "./model.js";

function q(s: string): string {
  return (
    '"' +
    s
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\n/g, "\\n")
      .replace(/\t/g, "\\t") +
    '"'
  );
}

export function printElemento(e: Elemento): string[] {
  const out: string[] = [`elemento ${e.id} :: ${e.natura}`];
  if (e.testo !== null) out.push(`  dice ${q(e.testo)}`);
  if (e.fonte !== null) out.push(`  fonte ${q(e.fonte)}${e.fonteUrl ? ` @ ${e.fonteUrl}` : ""}`);
  if (e.sostegno !== null) out.push(`  sostegno ${e.sostegno}`);
  if (e.di !== null) out.push(`  di ${e.di}`);
  if (e.valuta.length) out.push(`  valuta ${e.valuta.join(", ")}`);
  if (e.adottata) out.push(`  adottata`);
  if (e.cambiato !== null) out.push(`  cambiato ${q(e.cambiato)}`);
  if (e.allineato) out.push(`  allineato`);
  if (e.scartata !== null) out.push(`  scartata ${q(e.scartata)}`);
  if (e.dipendeDa.length) out.push(`  dipende da ${e.dipendeDa.join(", ")}`);
  if (e.tocca.length) out.push(`  tocca ${e.tocca.join(", ")}`);
  if (e.obietta.length) out.push(`  obietta ${e.obietta.join(", ")}`);
  if (e.rispondeA !== null) out.push(`  risponde a ${e.rispondeA}`);
  if (e.replica !== null) out.push(`  replica ${q(e.replica)}`);
  return out;
}

export function print(rag: Ragionamento): string {
  if (rag.profilo === "filosofia") {
    const blocks: string[][] = [[`filosofia ${q(rag.titolo ?? "senza titolo")}`]];
    if (rag.ambito) blocks.push([`ambito ${q(rag.ambito)}`]);
    for (const e of [...rag.elementi].sort((a, b) => a.line - b.line)) {
      const element = [`elemento ${e.id} :: ${e.natura}`];
      const meta = rag.filosofia?.elements.find((item) => item.id === e.id);
      if (e.testo !== null) element.push(`  dice ${q(e.testo)}`);
      if (e.naturaEnunciato) element.push(`  natura ${e.naturaEnunciato}`);
      if (meta?.reconstructionStatus) element.push(`  statuto ${meta.reconstructionStatus}`);
      if (meta?.attributedTo !== null && meta?.attributedTo !== undefined) {
        element.push(`  attribuita_a ${q(meta.attributedTo)}`);
      }
      if (meta?.caseForm) element.push(`  forma_caso ${meta.caseForm}`);
      const note = meta?.note ?? e.stato;
      if (note !== null && note !== undefined) element.push(`  nota ${q(note)}`);
      const sources = meta?.sources ?? (e.fonti ?? []).map((source, index) => ({
        id: `${e.id}_fonte_${index + 1}`,
        title: source.titolo,
        url: source.url,
      }));
      for (const source of sources) {
        element.push(`  fonte ${source.id} ${q(source.title)}${source.url ? ` @ ${source.url}` : ""}`);
      }
      for (const anchor of meta?.anchors ?? []) {
        const quote = anchor.quote !== null ? ` citazione ${q(anchor.quote)}` : "";
        const locator = anchor.locator !== null ? ` localizzatore ${q(anchor.locator)}` : "";
        element.push(`  ancora ${anchor.sourceId}${quote}${locator}`);
      }
      blocks.push(element);
    }
    for (const relation of rag.relazioniFilosofiche ?? []) {
      const outcome = relation.outcome ? ` esito ${relation.outcome}` : "";
      const strength = relation.strength ? ` forza ${relation.strength}` : "";
      blocks.push([`relazione ${relation.tipo} ${relation.da} -> ${relation.a}${outcome}${strength}`]);
    }
    return blocks.map((block) => block.join("\n")).join("\n\n") + "\n";
  }

  const blocks: string[][] = [];

  if (rag.titolo !== null) blocks.push([`ragionamento ${q(rag.titolo)}`]);
  if (rag.tipo !== null) blocks.push([`tipo ${rag.tipo}`]);
  if (rag.caso !== null) blocks.push([`caso ${q(rag.caso)}`]);
  if (rag.decisore !== null)
    blocks.push([`decisore ${rag.decisore.id}: ${q(rag.decisore.nome)}`]);
  if (rag.interessati.length)
    blocks.push(rag.interessati.map((i) => `interessato ${i.id}: ${q(i.nome)}`));
  if (rag.documenti.length)
    blocks.push(
      rag.documenti.map(
        (d) => `documento ${d.id}: ${q(d.titolo)}` + (d.url ? ` @ ${d.url}` : "")
      )
    );

  const perDimensione: Record<Dimensione, Elemento[]> = {
    reality: [],
    context: [],
    scenario: [],
    problem: [],
    decision: [],
  };
  for (const e of rag.elementi) perDimensione[e.dimensione].push(e);
  for (const dim of DIMENSIONI) {
    for (const e of perDimensione[dim]) blocks.push(printElemento(e));
  }

  return blocks.map((b) => b.join("\n")).join("\n\n") + "\n";
}
