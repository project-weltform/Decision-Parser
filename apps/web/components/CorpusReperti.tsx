"use client";

// L'esploratore dei reperti: tutti i reperti di tutti i casi, come insieme.
//
// È un componente client perché filtrare e raggruppare è ciò che un ricercatore
// fa di continuo («tutti i prescrittivo_da_descrittivo del corpus»), e farlo con
// un ricaricamento della pagina renderebbe il lavoro scomodo. I dati non li
// calcola lui: arrivano già dal server, dal validatore vero, e questo componente
// li dispone soltanto. Ordine, filtro e raggruppamento non cambiano un numero:
// cambiano che cosa si vede.

import { useMemo, useState } from "react";
import type { RepertoCorpus } from "../lib/corpus";

interface Props {
  reperti: RepertoCorpus[];
  casi: Array<{ id: string; titolo: string | null }>;
  /** il tipo dichiarato di ciascun caso, per filtrare i reperti per tipo */
  tipi: Array<{ chiave: string; label: string }>;
  tipoPerCaso: Record<string, string>;
  famiglie: Array<{ kind: string; label: string }>;
  dimensioni: Array<{ chiave: string; label: string }>;
  codici: Array<{ code: string; kind: string; titolo: string; totale: number }>;
}

type Raggruppa = "nessuno" | "codice" | "famiglia" | "caso" | "dimensione";

const RAGGRUPPAMENTI: Array<{ chiave: Raggruppa; label: string }> = [
  { chiave: "nessuno", label: "nessuno — elenco continuo" },
  { chiave: "codice", label: "per codice" },
  { chiave: "famiglia", label: "per famiglia" },
  { chiave: "caso", label: "per caso" },
  { chiave: "dimensione", label: "per dimensione dell'elemento" },
];

/** L'indirizzo che apre il caso nel tool, fermo sull'elemento colpito. */
function linkAlCaso(casoId: string, elemento: string | null): string {
  const base = `/?caso=${encodeURIComponent(casoId)}`;
  return elemento ? `${base}&sel=${encodeURIComponent(elemento)}` : base;
}

function etichettaDimensione(chiave: string | null, dimensioni: Props["dimensioni"]): string {
  if (!chiave) return "il ragionamento intero";
  return dimensioni.find((d) => d.chiave === chiave)?.label ?? chiave;
}

export default function CorpusReperti({ reperti, casi, tipi, tipoPerCaso, famiglie, dimensioni, codici }: Props) {
  const [codice, setCodice] = useState("");
  const [famiglia, setFamiglia] = useState("");
  const [caso, setCaso] = useState("");
  const [tipo, setTipo] = useState("");
  const [dimensione, setDimensione] = useState("");
  const [raggruppa, setRaggruppa] = useState<Raggruppa>("codice");

  const filtrati = useMemo(
    () =>
      reperti.filter(
        (r) =>
          (!codice || r.code === codice) &&
          (!famiglia || r.kind === famiglia) &&
          (!caso || r.casoId === caso) &&
          (!tipo || (tipoPerCaso[r.casoId] ?? "senza tipo") === tipo) &&
          (!dimensione || (r.dimensione ?? "ragionamento") === dimensione)
      ),
    [reperti, codice, famiglia, caso, tipo, tipoPerCaso, dimensione]
  );

  // i codici che il filtro corrente lascia possibili, per non offrire scelte vuote
  const codiciDelFiltro = useMemo(() => {
    const attivi = new Set<string>(
      reperti
        .filter(
          (r) =>
            (!famiglia || r.kind === famiglia) &&
            (!caso || r.casoId === caso) &&
            (!tipo || (tipoPerCaso[r.casoId] ?? "senza tipo") === tipo) &&
            (!dimensione || (r.dimensione ?? "ragionamento") === dimensione)
        )
        .map((r) => r.code)
    );
    return codici.filter((c) => attivi.has(c.code));
  }, [reperti, codici, famiglia, caso, tipo, tipoPerCaso, dimensione]);

  const gruppi = useMemo(() => {
    if (raggruppa === "nessuno") return [{ chiave: "", titolo: "", nota: "", voci: filtrati }];
    const m = new Map<string, { titolo: string; nota: string; voci: RepertoCorpus[] }>();
    for (const r of filtrati) {
      let chiave: string;
      let titolo: string;
      let nota = "";
      switch (raggruppa) {
        case "codice":
          chiave = r.code;
          titolo = r.titolo;
          nota = r.code;
          break;
        case "famiglia":
          chiave = r.kind;
          titolo = famiglie.find((f) => f.kind === r.kind)?.label ?? r.kind;
          break;
        case "caso":
          chiave = r.casoId;
          titolo = r.casoTitolo ?? r.casoId;
          nota = r.casoId;
          break;
        case "dimensione":
          chiave = r.dimensione ?? "ragionamento";
          titolo = etichettaDimensione(r.dimensione, dimensioni);
          nota = r.dimensione ? "" : "reperti che riguardano il documento intero";
          break;
      }
      const g = m.get(chiave) ?? { titolo, nota, voci: [] };
      g.voci.push(r);
      m.set(chiave, g);
    }
    return [...m.entries()]
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .map(([chiave, g]) => ({ chiave, ...g }));
  }, [filtrati, raggruppa, famiglie, dimensioni]);

  const attivi =
    (codice ? 1 : 0) + (famiglia ? 1 : 0) + (caso ? 1 : 0) + (tipo ? 1 : 0) + (dimensione ? 1 : 0);

  return (
    <div className="corpus-reperti">
      <div className="corpus-filtri" role="group" aria-label="filtri dei reperti">
        <label className="corpus-filtro">
          <span>codice</span>
          <select value={codice} onChange={(e) => setCodice(e.target.value)}>
            <option value="">tutti i codici ({reperti.length})</option>
            {codiciDelFiltro.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.totale}
              </option>
            ))}
          </select>
        </label>

        <label className="corpus-filtro">
          <span>famiglia</span>
          <select
            value={famiglia}
            onChange={(e) => {
              setFamiglia(e.target.value);
              setCodice("");
            }}
          >
            <option value="">tutte le famiglie</option>
            {famiglie.map((f) => (
              <option key={f.kind} value={f.kind}>
                {f.label}
              </option>
            ))}
          </select>
        </label>

        <label className="corpus-filtro">
          <span>caso</span>
          <select value={caso} onChange={(e) => setCaso(e.target.value)}>
            <option value="">tutti i casi</option>
            {casi.map((c) => (
              <option key={c.id} value={c.id}>
                {c.titolo ?? c.id}
              </option>
            ))}
          </select>
        </label>

        <label className="corpus-filtro">
          <span>tipo del caso</span>
          <select
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value);
              setCaso("");
            }}
          >
            <option value="">tutti i tipi</option>
            {tipi.map((t) => (
              <option key={t.chiave} value={t.chiave}>
                {t.label}
              </option>
            ))}
            <option value="senza tipo">senza tipo</option>
          </select>
        </label>

        <label className="corpus-filtro">
          <span>dimensione</span>
          <select value={dimensione} onChange={(e) => setDimensione(e.target.value)}>
            <option value="">tutte le dimensioni</option>
            {dimensioni.map((d) => (
              <option key={d.chiave} value={d.chiave}>
                {d.label}
              </option>
            ))}
            <option value="ragionamento">il ragionamento intero</option>
          </select>
        </label>

        <label className="corpus-filtro">
          <span>raggruppa</span>
          <select value={raggruppa} onChange={(e) => setRaggruppa(e.target.value as Raggruppa)}>
            {RAGGRUPPAMENTI.map((r) => (
              <option key={r.chiave} value={r.chiave}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="corpus-filtri-esito" aria-live="polite">
        {filtrati.length} reperti su {reperti.length}
        {attivi > 0 ? (
          <button
            type="button"
            className="corpus-azzera"
            onClick={() => {
              setCodice("");
              setFamiglia("");
              setCaso("");
              setDimensione("");
            }}
          >
            azzera i filtri
          </button>
        ) : null}
      </p>

      {filtrati.length === 0 ? (
        <p className="corpus-vuoto">
          Nessun reperto con questi filtri. Il corpus è lo stesso: è il filtro che non trova nulla.
        </p>
      ) : (
        gruppi.map((g) => (
          <div key={g.chiave || "tutti"} className="corpus-gruppo">
            {g.chiave ? (
              <h4 className="corpus-gruppo-testa">
                <span>{g.titolo}</span>
                <span className="corpus-gruppo-nota">
                  {g.nota ? <code>{g.nota}</code> : null} {g.voci.length}
                </span>
              </h4>
            ) : null}
            <ul className="corpus-reperti-elenco">
              {g.voci.map((r, i) => (
                <li key={`${r.casoId}-${r.code}-${r.elemento ?? "x"}-${i}`} className={`corpus-reperto corpus-reperto-${r.kind}`}>
                  <div className="corpus-reperto-testa">
                    <code className="corpus-reperto-codice">{r.code}</code>
                    <span className="corpus-reperto-famiglia">{r.kind}</span>
                  </div>
                  <p className="corpus-reperto-dettaglio">{r.dettaglio}</p>
                  <p className="corpus-reperto-dove">
                    <a href={linkAlCaso(r.casoId, r.elemento ?? (r.interessato ?? null))}>
                      {r.elemento ? (
                        <>
                          <code>{r.elemento}</code>
                          {r.riga ? `, riga ${r.riga}` : ""} → apri nel caso
                        </>
                      ) : r.interessato ? (
                        <>
                          interessato <code>{r.interessato}</code> → apri nel caso
                        </>
                      ) : (
                        <>il ragionamento intero → apri il caso</>
                      )}
                    </a>
                    <span className="corpus-reperto-caso">
                      {" "}
                      · {r.casoTitolo ?? r.casoId}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </div>
  );
}
